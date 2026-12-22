// Reads the person from the OCR text of an INE (front, back or both pasted together). The front gives
// name and address by their printed labels; the back's machine-readable zone and the CURP confirm the
// name, birth date and sex. Elector key, CIC/OCR numbers, section and validity are never read out (X21).
import { isRegisteredGivenName } from '../gender/cdmx';
import { placeLine, streetLine } from './address-lines';
import { curpBirthDate, curpGender, findCurp } from './curp';
import { readMrz, type MrzRead } from './mrz';
import { fold, isoDate, lines, nameWords, titleCase, type NameWords } from './text';
import { read, type PersonField, type ReadFields, type ReadValue } from './types';

const LABELS =
  /^(NOMBRE|DOMICILIO|CLAVE|CURP|FECHA|SEXO|SECCION|ANO DE|AÑO DE|VIGENCIA|EDAD|ESTADO \d|MUNICIPIO \d|LOCALIDAD|EMISION|INSTITUTO|CREDENCIAL|MEXICO)\b/u;

/** Labels and values printed in the column beside the name (OCR joins them to the same line). */
const BESIDE = /\s*\b(?:SEXO|FECHA DE NACIMIENTO|FECHA|EDAD)\b.*$|\s*\b\d{2}\/\d{2}\/\d{4}\b/gu;
const clean = (line: string): string => fold(line).replace(BESIDE, '').trim();

/** Lines printed under a label, up to the next label (at most `max`). */
function block(all: readonly string[], label: RegExp, max: number): string[] {
  const at = all.findIndex((line) => label.test(fold(line)));
  if (at < 0) return [];
  // Only what follows the label: OCR noise can come before it on the same line.
  const first = fold(all[at] ?? '');
  const found = label.exec(first);
  const rest = clean(found === null ? first : first.slice(found.index + found[0].length));
  const out = rest === '' ? [] : [rest];
  for (const line of all.slice(at + 1)) {
    if (out.length >= max) break;
    const text = clean(line);
    // A side label alone on its line ("EDAD 35", "SEXO M") or a lone date is skipped, not an end.
    if (text === '') continue;
    if (LABELS.test(fold(line))) break;
    out.push(text);
  }
  return out;
}

type Fields = ReadFields<PersonField>;

const PARTICLES = new Set(['DE', 'DEL', 'LA', 'LAS', 'LOS', 'Y']);

/** Every word is a given name the CDMX civil registry has (or a particle): OCR misreads rarely are. */
const registeredNames = (value: string): boolean =>
  fold(value)
    .split(/\s+/u)
    .every((word) => PARTICLES.has(word) || isRegisteredGivenName(word));

function frontName(all: readonly string[]): Fields {
  const [first, second, third] = block(all, /^NOMBRE\b/u, 3).map(nameWords);
  if (first === undefined || second === undefined) return {};
  const out: Fields = {};
  const put = (key: keyof Fields, words: NameWords, clear: boolean): void => {
    if (words.value !== '') out[key] = read(words.value, clear && !words.noisy);
  };
  if (third === undefined) {
    put('last_name_1', first, false);
    put('first_names', second, false);
    return out;
  }
  put('last_name_1', first, true);
  put('last_name_2', second, true);
  put('first_names', third, registeredNames(third.value));
  return out;
}

const COLONY =
  /^(?:COL(?:ONIA)?\.?|FRACC(?:IONAMIENTO)?\.?|BARRIO|BO\.?|U\.? ?HAB\.?)?\s*(.*?)\s*(\d{5})$/u;

/** Stray one- or two-letter marks the card's background leaves before "COL". */
const COLONY_NOISE = /^(?:\S{1,2}\s+)+(?=COL)/u;

/**
 * Street, colony and place, anchored on the colony line (the one with the postal code): noise on the
 * label's own line would otherwise shift every line. Text after the postal code is noise.
 */
function addressLines(all: readonly string[]): (string | undefined)[] {
  const found = block(all, /\bDOMICILIO\b/u, 4);
  const at = found.findIndex((line) => /\b\d{5}\b/u.test(line));
  if (at < 1) return found.slice(0, 3);
  const colony = (found[at] ?? '').replace(/(\d{5})\b.*$/u, '$1').replace(COLONY_NOISE, '');
  return [found[at - 1], colony, found[at + 1]];
}

function frontAddress(all: readonly string[]): Fields {
  const [street, colony, place] = addressLines(all);
  if (street === undefined) return {};
  const out: Fields = { ...streetLine(street) };
  const c = colony === undefined ? null : COLONY.exec(colony);
  const withColony: Fields =
    c === null
      ? out
      : {
          ...out,
          colony: read(titleCase(c[1] ?? ''), (c[1] ?? '') !== ''),
          postal_code: read(c[2] ?? '', true),
        };
  return place === undefined ? withColony : { ...withColony, ...placeLine(place) };
}

/** The date printed under or beside its label; OCR often puts a name line between the two. */
function printedBirthDate(all: readonly string[]): string | undefined {
  const m = /FECHA DE NACIMIENTO[\s\S]{0,60}?(\d{2})\/(\d{2})\/(\d{4})/u.exec(fold(all.join('\n')));
  return m === null ? undefined : isoDate(Number(m[3]), Number(m[2]), Number(m[1]));
}

function printedGender(all: readonly string[]): MrzRead['gender'] {
  const m = /\bSEXO\s*[:.]?\s*([HMX])\b/u.exec(fold(all.join('\n')));
  if (m === null) return undefined;
  if (m[1] === 'X') return 'X';
  return m[1] === 'H' ? 'masculino' : 'femenino';
}

/**
 * A CURP with a valid check digit is the anchor; otherwise two sources must agree. A lone or
 * disagreeing source is shown to review, with the anchor's value when there is one.
 */
function agree(
  anchor: string | undefined,
  others: readonly (string | undefined)[],
): ReadValue | undefined {
  const known = others.filter((v): v is string => v !== undefined);
  const value = anchor ?? known[0];
  if (value === undefined) return undefined;
  const all = anchor === undefined ? known : [anchor, ...known];
  return read(value, all.every((v) => v === value) && (anchor !== undefined || known.length > 1));
}

const NAME_KEYS: readonly ('first_names' | 'last_name_1' | 'last_name_2')[] = [
  'first_names',
  'last_name_1',
  'last_name_2',
];

function confirmName(front: Fields, mrz: Fields): Fields {
  const out: Fields = { ...mrz, ...front };
  for (const key of NAME_KEYS) {
    const f = front[key];
    const m = mrz[key];
    if (f !== undefined && m !== undefined)
      out[key] = read(f.value, fold(f.value) === fold(m.value));
  }
  return out;
}

const ADULT_AGE = 18;
const OLDEST_AGE = 110;

/** Only INE holders' dates: adults (the INE is issued at 18) and not older than 110. */
function adultBirth(date: string | undefined, today: Date): string | undefined {
  if (date === undefined) return undefined;
  const year = today.getUTCFullYear();
  const day = today.toISOString().slice(4, 10);
  const latest = `${String(year - ADULT_AGE)}${day}`;
  const earliest = `${String(year - OLDEST_AGE)}${day}`;
  return date <= latest && date >= earliest ? date : undefined;
}

/** Birth date and sex from the CURP, the printed front and the machine-readable zone together. */
function fromCurp<T>(curp: string | undefined, pick: (curp: string) => T): T | undefined {
  return curp === undefined ? undefined : pick(curp);
}

interface Sources {
  readonly curp: ReadValue | undefined;
  readonly mrz: MrzRead;
}

function birthAndGender(all: readonly string[], { curp, mrz }: Sources, today: Date): Fields {
  const out: Fields = {};
  const trusted = curp?.status === 'leido' ? curp.value : undefined;
  const doubtful = curp?.status === 'revisar' ? curp.value : undefined;
  const adult = (date: string | undefined): string | undefined => adultBirth(date, today);
  const birth = agree(adult(fromCurp(trusted, curpBirthDate)), [
    adult(fromCurp(doubtful, curpBirthDate)),
    adult(printedBirthDate(all)),
    adult(mrz.birthDate),
  ]);
  const printed = printedGender(all);
  const unspecified = curp?.value.charAt(10) === 'X' || printed === 'X' || mrz.gender === 'X';
  const gender = unspecified
    ? read('X', false)
    : agree(fromCurp(trusted, curpGender), [fromCurp(doubtful, curpGender), printed, mrz.gender]);
  if (birth !== undefined) out.birth_date = birth;
  if (gender !== undefined) out.gender = gender;
  return out;
}

/** Everything the INE text says about the person, field by field. Unread fields are left out. */
export function readIne(text: string, today: Date): Fields {
  const all = lines(text);
  const mrz = readMrz(text, today);
  const curp = findCurp(text, today);
  const out: Fields = {
    ...confirmName(frontName(all), mrz.name),
    ...frontAddress(all),
    ...birthAndGender(all, { curp, mrz }, today),
  };
  if (curp !== undefined) {
    out.curp = curp;
    // RFC without its 3-character homoclave: the agent adds it if they have it.
    out.rfc = read(curp.value.slice(0, 10), false);
  }
  return out;
}
