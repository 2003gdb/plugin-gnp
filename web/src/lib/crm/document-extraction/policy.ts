// Reads a policy from the text of its photo or PDF, whatever the insurer. Each insurer prints its own
// layout, so this only takes what a printed label or a fixed pattern shows; the rest stays empty for
// the agent. Card numbers are never mapped to any field.
import { rfcCheckDigitOk } from '../identity-hints';
import { suggestNameParts } from '../name-suggestion';
import { findVin } from './vin';
import { findDates, fold, lines, titleCase } from './text';
import { read, type PolicyRead, type ReadFields, type ReadValue, type VehicleField } from './types';

// Banks also issue the card the premium is charged to: their name counts only next to "SEGUROS".
const INSURERS: readonly (readonly [string, RegExp])[] = [
  ['GNP', /\bGNP\b|GRUPO NACIONAL PROVINCIAL/gu],
  ['Quálitas', /QUALITAS/gu],
  ['AXA', /\bAXA\b/gu],
  ['HDI', /\bHDI\b/gu],
  ['Chubb', /\bCHUBB\b/gu],
  ['Mapfre', /\bMAPFRE\b/gu],
  ['Zurich', /\bZURICH\b/gu],
  ['Banorte', /SEGUROS BANORTE|BANORTE SEGUROS/gu],
  ['Allianz', /\bALLIANZ\b/gu],
  ['Seguros Atlas', /SEGUROS ATLAS/gu],
  ['Inbursa', /SEGUROS INBURSA|INBURSA SEGUROS/gu],
  ['Afirme', /SEGUROS AFIRME|AFIRME SEGUROS/gu],
  ['MetLife', /\bMETLIFE\b/gu],
  ['BBVA Seguros', /SEGUROS BBVA|\bBBVA (?:BANCOMER )?SEGUROS/gu],
  ['ANA Seguros', /\bANA SEGUROS\b/gu],
  ['Seguros El Potosí', /EL POTOSI/gu],
  ['Primero Seguros', /PRIMERO SEGUROS/gu],
  ['Sura', /\bSURA\b/gu],
  ['Seguros Monterrey', /MONTERREY NEW YORK LIFE|SEGUROS MONTERREY/gu],
];

const LINES: readonly (readonly [string, RegExp])[] = [
  ['autos', /AUTOMOVIL|AUTOS\b|VEHICULO|\bPLACAS\b|NUMERO DE SERIE|\bVIN\b/gu],
  ['gastos_medicos', /GASTOS MEDICOS/gu],
  ['vida', /\bVIDA\b/gu],
  ['hogar', /\bHOGAR\b|CASA HABITACION/gu],
  ['danos', /\bDANOS\b|\bEMPRESARIAL\b/gu],
];

interface Mention {
  readonly value: string;
  readonly n: number;
}

/** The options mentioned in the text, most mentioned first. */
function mentions(text: string, options: readonly (readonly [string, RegExp])[]): Mention[] {
  return options
    .map(([value, pattern]) => ({ value, n: text.match(pattern)?.length ?? 0 }))
    .filter(({ n }) => n > 0)
    .sort((a, b) => b.n - a.n);
}

/** The line of business with the most mentions; `revisar` when two tie. */
function mostMentioned(
  text: string,
  options: readonly (readonly [string, RegExp])[],
): ReadValue | undefined {
  const [best, next] = mentions(text, options);
  if (best === undefined) return undefined;
  return read(best.value, next === undefined || next.n < best.n);
}

/** The most mentioned insurer; `revisar` as soon as a second insurer appears. */
function insurer(text: string): ReadValue | undefined {
  const [best, next] = mentions(text, INSURERS);
  return best === undefined ? undefined : read(best.value, next === undefined);
}

// "Póliza", "No. de póliza", "Número de póliza": the id after it. Headings ("póliza individual") hold no
// digit and are skipped, and so is the previous policy a renewal names.
const POLICY_NUMBER =
  /POLIZA\s*(?:NUMERO|NUM\.?|NO\.?|N°|#)?\s*[:.]?\s*([A-Z0-9][A-Z0-9/-]{4,24})/gu;
const PREVIOUS_POLICY = /ANTERIOR|RENUEVA|RENOVACION/u;

function policyNumber(text: string): ReadValue | undefined {
  for (const m of text.matchAll(POLICY_NUMBER)) {
    const value = m[1] ?? '';
    const line = text.slice(text.lastIndexOf('\n', m.index) + 1, m.index + m[0].length);
    if (/\d/u.test(value) && !PREVIOUS_POLICY.test(line)) return read(value, true);
  }
  return undefined;
}

const VALIDITY = /\b(?:VIGENCIA|DESDE|HASTA)\b/u;
const OTHER_DATE = /EMISION|EXPEDICION|NACIMIENTO/u;
const DAY_MS = 86_400_000;

const aYear = (start: string, end: string): boolean => {
  const days = (Date.parse(end) - Date.parse(start)) / DAY_MS;
  return days >= 364 && days <= 366;
};

/** Lines that label the validity and print dates; a bare "VIGENCIA" heading takes the line below. */
function validityLines(all: readonly string[]): string[] {
  return all
    .map((line, i) => {
      const next = all[i + 1] ?? '';
      const heading =
        /\bVIGENCIA\b/u.test(line) && findDates(line).length === 0 && !VALIDITY.test(next);
      return heading && !OTHER_DATE.test(next) ? `${line} ${next}` : line;
    })
    .filter((line) => VALIDITY.test(line) && !OTHER_DATE.test(line) && findDates(line).length > 0);
}

/**
 * The validity: the dates on the lines that label it, in printed order. Confirmed when a year apart or
 * printed as "desde … hasta …"; else the first pair of dates a year apart anywhere, to review.
 */
function validity(
  all: readonly string[],
): Pick<ReadFields<'start_on' | 'end_on'>, 'start_on' | 'end_on'> {
  const text = validityLines(all).join('\n');
  const labelled = findDates(text);
  const [start, end] = labelled.length >= 2 ? labelled : yearApart(findDates(all.join('\n')));
  if (start === undefined || end === undefined) return {};
  const explicit = /\bDESDE\b/u.test(text) && /\bHASTA\b/u.test(text) && start < end;
  const ok = labelled.length >= 2 && (aYear(start, end) || explicit);
  return { start_on: read(start, ok), end_on: read(end, ok) };
}

function yearApart(dates: readonly string[]): (string | undefined)[] {
  for (const a of dates) for (const b of dates) if (aYear(a, b)) return [a, b];
  return [];
}

/** The total premium right after its label; "importe total de recargos" and the like are not it. */
function money(text: string): ReadValue | undefined {
  const m =
    /(?:PRIMA TOTAL|IMPORTE TOTAL|TOTAL A PAGAR)\s*[:.]?\s*(?:MXN|M\.N\.)?\s*\$?\s*([\d,]+\.\d{2})/u.exec(
      text,
    );
  return m?.[1] === undefined ? undefined : read(m[1].replace(/,/gu, ''), true);
}

const FREQUENCIES: readonly (readonly [string, RegExp])[] = [
  ['Anual', /\b(?:ANUAL|CONTADO)\b/u],
  ['Semestral', /\bSEMESTRAL\b/u],
  ['Trimestral', /\bTRIMESTRAL\b/u],
  ['Mensual', /\bMENSUAL\b/u],
];

function frequency(text: string): ReadValue | undefined {
  const label = /(?:FORMA DE PAGO|FRECUENCIA DE PAGO|PERIODICIDAD)\s*[:.]?\s*([A-Z ]{4,20})/u.exec(
    text,
  )?.[1];
  const found = FREQUENCIES.find(([, pattern]) => pattern.test(label ?? ''));
  return found === undefined ? undefined : read(found[0], true);
}

function labelled(text: string, label: RegExp, value: RegExp): string | undefined {
  const m = new RegExp(`(?:${label.source})\\s*[:.]?\\s*(${value.source})`, 'u').exec(text);
  return m?.[1]?.trim();
}

function vehicle(text: string): ReadFields<VehicleField> {
  const out: ReadFields<VehicleField> = {};
  const vin = findVin(text);
  if (vin !== undefined) out.vin = vin;
  const plates = labelled(text, /PLACAS?/u, /[A-Z0-9][A-Z0-9-]{4,9}/u);
  if (plates !== undefined && /\d/u.test(plates)) out.plates = read(plates, true);
  const year = labelled(text, /\bMODELO|\bANO MODELO/u, /(?:19[89]\d|20[0-3]\d)\b/u);
  if (year !== undefined) out.model_year = read(year, true);
  const description = labelled(
    text,
    /DESCRIPCION(?: DEL VEHICULO)?|\bVEHICULO\b/u,
    /[A-Z0-9][A-Z0-9 .,/-]{3,80}/u,
  );
  if (description !== undefined) out.description = read(titleCase(description), false);
  const found = brand(text);
  if (found !== undefined) out.brand = found;
  return out;
}

// One word, except the few two-word brands; labels on the same line must not join the brand.
const BRAND = /MERCEDES[ -]BENZ|ALFA ROMEO|LAND ROVER|GREAT WALL|[A-Z][A-Z-]{1,20}/u;
const COLUMN_LABEL = /^(?:TIPO|MODELO|SUBMARCA|VERSION|ANO|AÑO|SERIE|PLACAS|DESCRIPCION)$/u;

/** The brand after its label; when the label row is a table header, the first word of the row below. */
function brand(text: string): ReadValue | undefined {
  const same = labelled(text, /\bMARCA\b/u, BRAND);
  if (same === undefined) return undefined;
  if (!COLUMN_LABEL.test(same)) return read(titleCase(same), true);
  const below = /\bMARCA\b[^\n]*\n([^\n]*)/u.exec(text)?.[1] ?? '';
  const word = new RegExp(`^(?:${BRAND.source})`, 'u').exec(below)?.[0];
  return word === undefined || COLUMN_LABEL.test(word) ? undefined : read(titleCase(word), false);
}

function packageName(text: string): ReadValue | undefined {
  const value = labelled(
    text,
    /PAQUETE|COBERTURA|PLAN\b/u,
    /AMPLIA(?: PLUS)?|LIMITADA|RESPONSABILIDAD CIVIL|RC\b|INTEGRAL|BASICA/u,
  );
  return value === undefined ? undefined : read(titleCase(value), true);
}

const HOLDER_LABEL =
  /^(?:(?:NOMBRE(?: COMPLETO)? (?:DEL |DE LA )?|DATOS (?:DEL |DE LA )?)?(?:CONTRATANTE|TITULAR)(?: DEL SEGURO)?|NOMBRE Y DOMICILIO DEL CONTRATANTE)\b\s*[:.-]?\s*/u;
const NAME = /^[\p{L}][\p{L}\p{M}'’-]*(?: [\p{L}][\p{L}\p{M}'’-]*){1,14}$/u;
const OTHER_LABEL =
  /^(?:NOMBRE|DOMICILIO|RFC|R\.F\.C|POLIZA|ASEGURADO|BENEFICIARIO|AGENTE|COBERTURA|VIGENCIA|NUMERO|FECHA|DATOS|PRIMA|SEGURO)\b/u;
const RFC_VALUE = /^(?:DEL CONTRATANTE\s*[:.]?\s*)?([A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3})\b/u;
const RFC_LABEL = /\bR\.?F\.?C\.?\s*[:.]?\s*/u;

function policyHolder(all: readonly string[]): PolicyRead['person'] {
  const person: NonNullable<PolicyRead['person']> = {};
  for (const [i, line] of all.entries()) {
    const folded = fold(line);
    const explicitRfc = /^R\.?F\.?C\.? DEL CONTRATANTE\b\s*[:.]?\s*/u.exec(folded);
    if (explicitRfc !== null) {
      const value = RFC_VALUE.exec(folded.slice(explicitRfc[0].length))?.[1];
      if (value !== undefined) person.rfc ??= read(value, rfcCheckDigitOk(value));
    }
    const label = HOLDER_LABEL.exec(folded);
    if (label === null) continue;
    const next = all[i + 1] ?? '';
    const inline = line.slice(label[0].length).trim();
    const candidate = inline !== '' ? inline : next.replace(/^nombre(?: completo)?\s*:\s*/iu, '');
    const name = candidate.split(/\b(?:R\.?F\.?C\.?|DOMICILIO|C\.?P\.?)\s*:/iu)[0]?.trim() ?? '';
    if (person.first_names === undefined && !OTHER_LABEL.test(fold(name)) && NAME.test(name)) {
      const [first, paternal, maternal] = suggestNameParts(titleCase(name));
      for (const [field, value] of [
        ['first_names', first],
        ['last_name_1', paternal],
        ['last_name_2', maternal],
      ] as const)
        if (value !== '') person[field] = read(value, false);
    }

    const adjacent = inline === '' ? [next, all[i + 2] ?? ''] : [inline, next];
    for (const [offset, part] of adjacent.entries()) {
      const match = RFC_LABEL.exec(fold(part));
      if (match === null || (offset === 1 && match.index !== 0)) continue;
      const value = RFC_VALUE.exec(fold(part).slice(match.index + match[0].length))?.[1];
      if (value !== undefined) person.rfc ??= read(value, rfcCheckDigitOk(value));
    }
  }
  return Object.keys(person).length === 0 ? undefined : person;
}

/** Everything the policy text says, field by field. Unread fields are left out. */
export function readPolicy(raw: string): PolicyRead {
  const original = lines(raw);
  const all = original.map(fold);
  const text = all.join('\n');
  const policy: PolicyRead['policy'] = { ...validity(all) };
  const entries: [keyof PolicyRead['policy'], ReadValue | undefined][] = [
    ['insurer', insurer(text)],
    ['line', mostMentioned(text, LINES)],
    ['policy_number', policyNumber(text)],
    ['total_premium', money(text)],
    ['payment_frequency', frequency(text)],
    ['package', packageName(text)],
  ];
  for (const [key, value] of entries) if (value !== undefined) policy[key] = value;
  const car = policy.line?.value === 'autos' ? vehicle(text) : {};
  const person = policyHolder(original);
  return { policy, vehicle: car, ...(person === undefined ? {} : { person }) };
}
