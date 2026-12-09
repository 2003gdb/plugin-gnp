// Reads the person from the OCR text of an INE (front, back or both pasted together). The front gives
// name and address by their printed labels; the back's machine-readable zone and the CURP confirm the
// name, birth date and sex. Elector key, CIC/OCR numbers, section and validity are never read out (X21).
import { curpBirthDate, curpGender, findCurp } from './curp';
import { readMrz, type MrzRead } from './mrz';
import { fold, isoDate, lines, titleCase } from './text';
import { read, type PersonField, type ReadFields, type ReadValue } from './types';

const LABELS =
  /^(NOMBRE|DOMICILIO|CLAVE|CURP|FECHA|SEXO|SECCION|ANO DE|AÑO DE|VIGENCIA|EDAD|ESTADO \d|MUNICIPIO \d|LOCALIDAD|EMISION|INSTITUTO|CREDENCIAL|MEXICO)\b/u;

const STATE_ABBREVIATIONS: Readonly<Record<string, string>> = {
  AGS: 'Aguascalientes',
  BC: 'Baja California',
  BCS: 'Baja California Sur',
  CAMP: 'Campeche',
  CHIS: 'Chiapas',
  CHIH: 'Chihuahua',
  CDMX: 'Ciudad de México',
  DF: 'Ciudad de México',
  COAH: 'Coahuila',
  COL: 'Colima',
  DGO: 'Durango',
  GTO: 'Guanajuato',
  GRO: 'Guerrero',
  HGO: 'Hidalgo',
  JAL: 'Jalisco',
  MEX: 'Estado de México',
  MICH: 'Michoacán',
  MOR: 'Morelos',
  NAY: 'Nayarit',
  NL: 'Nuevo León',
  OAX: 'Oaxaca',
  PUE: 'Puebla',
  QRO: 'Querétaro',
  QROO: 'Quintana Roo',
  SLP: 'San Luis Potosí',
  SIN: 'Sinaloa',
  SON: 'Sonora',
  TAB: 'Tabasco',
  TAMPS: 'Tamaulipas',
  TLAX: 'Tlaxcala',
  VER: 'Veracruz',
  YUC: 'Yucatán',
  ZAC: 'Zacatecas',
};

/** Labels and values printed in the column beside the name (OCR joins them to the same line). */
const BESIDE = /\s*\b(?:SEXO|FECHA DE NACIMIENTO|FECHA|EDAD)\b.*$|\s*\b\d{2}\/\d{2}\/\d{4}\b/gu;
const clean = (line: string): string => fold(line).replace(BESIDE, '').trim();

/** Lines printed under a label, up to the next label (at most `max`). */
function block(all: readonly string[], label: RegExp, max: number): string[] {
  const at = all.findIndex((line) => label.test(fold(line)));
  if (at < 0) return [];
  const rest = clean(fold(all[at] ?? '').replace(label, ''));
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

function frontName(all: readonly string[]): Fields {
  const [first, second, third] = block(all, /^NOMBRE\b/u, 3).map(titleCase);
  if (first === undefined || second === undefined) return {};
  if (third === undefined)
    return { last_name_1: read(first, false), first_names: read(second, false) };
  return {
    last_name_1: read(first, true),
    last_name_2: read(second, true),
    first_names: read(third, true),
  };
}

const STREET = /^(.*?)\s+(\d+[A-Z]?|S\/?N)(?:\s+(?:INT|DEPTO|DEP)\.?\s*([A-Z0-9-]+))?$/u;
const COLONY =
  /^(?:COL(?:ONIA)?\.?|FRACC(?:IONAMIENTO)?\.?|BARRIO|BO\.?|U\.? ?HAB\.?)?\s*(.*?)\s*(\d{5})$/u;

function streetLine(line: string): Fields {
  const m = STREET.exec(line);
  if (m === null) return { street: read(titleCase(line), false) };
  const out: Fields = {
    street: read(titleCase(m[1] ?? ''), true),
    ext_number: read(m[2] ?? '', true),
  };
  return m[3] === undefined ? out : { ...out, int_number: read(m[3], true) };
}

function placeLine(line: string): Fields {
  const [municipality, state] = line.split(',').map((part) => part.replace(/\.$/u, '').trim());
  const out: Fields =
    municipality === undefined || municipality === ''
      ? {}
      : { municipality: read(titleCase(municipality), true) };
  if (state === undefined || state === '') return out;
  const full = STATE_ABBREVIATIONS[state.replace(/\./gu, '')];
  return {
    ...out,
    state: read(full ?? titleCase(state), full !== undefined),
    country: read('México', true),
  };
}

function frontAddress(all: readonly string[]): Fields {
  const [street, colony, place] = block(all, /^DOMICILIO\b/u, 3);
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

function printedBirthDate(all: readonly string[]): string | undefined {
  const m = /FECHA DE NACIMIENTO\s*[:.]?\s*(\d{2})\/(\d{2})\/(\d{4})/u.exec(fold(all.join('\n')));
  return m === null ? undefined : isoDate(Number(m[3]), Number(m[2]), Number(m[1]));
}

function printedGender(all: readonly string[]): 'femenino' | 'masculino' | undefined {
  const m = /\bSEXO\s*[:.]?\s*([HM])\b/u.exec(fold(all.join('\n')));
  if (m === null) return undefined;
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

/** Birth date and sex from the CURP, the printed front and the machine-readable zone together. */
function fromCurp<T>(curp: string | undefined, pick: (curp: string) => T): T | undefined {
  return curp === undefined ? undefined : pick(curp);
}

function birthAndGender(all: readonly string[], curp: ReadValue | undefined, mrz: MrzRead): Fields {
  const out: Fields = {};
  const trusted = curp?.status === 'leido' ? curp.value : undefined;
  const doubtful = curp?.status === 'revisar' ? curp.value : undefined;
  const birth = agree(fromCurp(trusted, curpBirthDate), [
    fromCurp(doubtful, curpBirthDate),
    printedBirthDate(all),
    mrz.birthDate,
  ]);
  const gender = agree(fromCurp(trusted, curpGender), [
    fromCurp(doubtful, curpGender),
    printedGender(all),
    mrz.gender,
  ]);
  if (birth !== undefined) out.birth_date = birth;
  if (gender !== undefined) out.gender = gender;
  return out;
}

/** Everything the INE text says about the person, field by field. Unread fields are left out. */
export function readIne(text: string, today: Date): Fields {
  const all = lines(text);
  const mrz = readMrz(text, today);
  const curp = findCurp(text);
  const out: Fields = {
    ...confirmName(frontName(all), mrz.name),
    ...frontAddress(all),
    ...birthAndGender(all, curp, mrz),
  };
  if (curp !== undefined) {
    out.curp = curp;
    // RFC without its 3-character homoclave: the agent adds it if they have it.
    out.rfc = read(curp.value.slice(0, 10), false);
  }
  return out;
}
