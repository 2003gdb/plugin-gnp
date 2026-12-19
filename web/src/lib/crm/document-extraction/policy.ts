// Reads a policy from the text of its photo or PDF, whatever the insurer. Each insurer prints its own
// layout, so this only takes what a printed label or a fixed pattern shows; the rest stays empty for
// the agent. Card numbers are never mapped to any field.
import { extractPolicyHolder } from './policy-holder';
import { extractPolicyVehicle } from './policy-vehicle';
import { findDates, fold, lines, titleCase } from './text';
import { read, type PolicyRead, type ReadFields, type ReadValue } from './types';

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

/** The total premium right after its label; "importe total de recargos" and "anterior" are not it. */
function money(text: string): ReadValue | undefined {
  const m =
    /(?:PRIMA TOTAL|IMPORTE TOTAL(?:\s+(?:ACTUAL|VERSION))?|IMPORTE POR PAGAR|TOTAL A PAGAR)\s*[:.]?\s*(?:MXN|M\.N\.)?\s*\$?\s*([\d,]+\.\d{2})/u.exec(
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

const FREQUENCY_LABEL = /(?:FORMA DE PAGO|FRECUENCIA DE PAGO|PERIODICIDAD)/u;

function matchFrequency(source: string): ReadValue | undefined {
  const found = FREQUENCIES.find(([, pattern]) => pattern.test(source));
  return found === undefined ? undefined : read(found[0], true);
}

/** Reads payment frequency inline after its label, or from the row below when printed as a table header. */
function frequency(all: readonly string[]): ReadValue | undefined {
  for (let i = 0; i < all.length; i += 1) {
    const line = all[i] ?? '';
    const m = FREQUENCY_LABEL.exec(line);
    if (m === null) continue;
    const inline = matchFrequency(line.slice(m.index + m[0].length, m.index + m[0].length + 24));
    if (inline !== undefined) return inline;
    const below = matchFrequency(all[i + 1] ?? '');
    if (below !== undefined) return below;
  }
  return undefined;
}

const PACKAGE_VALUE =
  /AMPLIA(?: PLUS| TOTAL)?|LIMITADA|RESPONSABILIDAD CIVIL|RC\b|INTEGRAL|BASICA|ESENCIAL|PREMIUM/u;
const STANDALONE_PACKAGE =
  /^(?:AMPLIA(?: PLUS| TOTAL)?|LIMITADA|RESPONSABILIDAD CIVIL|INTEGRAL|BASICA|ESENCIAL|PREMIUM)$/u;

function packageName(all: readonly string[], text: string): ReadValue | undefined {
  const m = new RegExp(`(?:PAQUETE|COBERTURA|PLAN\\b)\\s*[:.]?\\s*(${PACKAGE_VALUE.source})`, 'u').exec(
    text,
  );
  if (m?.[1] !== undefined) return read(titleCase(m[1].trim()), true);
  // Insurers such as GNP print the package name on its own line in the cover header.
  const standalone = all.slice(0, 15).find((line) => STANDALONE_PACKAGE.test(line));
  return standalone === undefined ? undefined : read(titleCase(standalone), true);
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
    ['payment_frequency', frequency(all)],
    ['package', packageName(all, text)],
  ];
  for (const [key, value] of entries) if (value !== undefined) policy[key] = value;
  const person = extractPolicyHolder(original);
  const car =
    policy.line?.value === 'autos' ? extractPolicyVehicle(all, person?.state?.value) : {};
  return { policy, vehicle: car, ...(person === undefined ? {} : { person }) };
}
