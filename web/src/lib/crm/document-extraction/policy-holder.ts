// Policyholder and habitual-driver extraction for readPolicy (both inline and tabular layouts).
import { rfcCheckDigitOk } from '../identity-hints';
import { suggestNameParts } from '../name-suggestion';
import { splitFullName } from '../name-split';
import { streetLine } from './address-lines';
import { normalizeMexicanState, stateFromPostalCode } from './mexico-states';
import { fold, titleCase } from './text';
import { read, type PersonField, type ReadFields } from './types';

type HolderFields = ReadFields<PersonField>;

const HOLDER_LABEL =
  /^(?:(?:NOMBRE(?: COMPLETO)? (?:DEL |DE LA )?|DATOS (?:DEL |DE LA )?)?(?:CONTRATANTE|TITULAR)(?: DEL SEGURO)?|NOMBRE Y DOMICILIO DEL CONTRATANTE)\b\s*[:.-]?\s*/u;
const NAME = /^[\p{L}][\p{L}\p{M}'’-]*(?: [\p{L}][\p{L}\p{M}'’-]*){1,14}$/u;
const OTHER_LABEL =
  /^(?:NOMBRE|DOMICILIO|DIRECCION|CODIGO|REFERENCIA|RFC|R\.F\.C|POLIZA|ASEGURADO|BENEFICIARIO|AGENTE|COBERTURA|VIGENCIA|NUMERO|FECHA|DATOS|PRIMA|SEGURO)\b/u;
const BLOCK_END =
  /^(?:VEHICULO ASEGURADO|DATOS DEL VEHICULO|DESGLOSE DE COBERTURAS|CONSIDERACIONES|DETALLE DE PRIMA|ASEGURADO\b|BENEFICIARIO|CONDUCTOR HABITUAL|INFORMACION ADICIONAL|AGENTE\b|[A-Z]{2,4}\d{3}[A-Z0-9]{15,}\b)/u;
const RFC_VALUE = /^(?:DEL CONTRATANTE\s*[:.]?\s*)?([A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3})\b/u;
const RFC_LABEL = /\bR\.?F\.?C\.?\s*[:.]?\s*/u;
const POSTAL = /\b(?:C\.?\s?P\.?|CODIGO POSTAL)\s*[:.]?\s*(\d{5})\b/u;
const DRIVER_HEADER = /\bCONDUCTOR HABITUAL\b.*\bSEXO\b/u;
const DRIVER_ROW = /^(?:\d+\s+)?(.+?)\s+(?:\d{1,3}\s+)?(MASCULINO|FEMENINO)\b/u;

function holderBlock(all: readonly string[], start: number): string[] {
  const block: string[] = [];
  for (let i = start + 1; i < all.length && block.length < 12; i += 1) {
    const line = all[i] ?? '';
    if (BLOCK_END.test(fold(line))) break;
    block.push(line);
  }
  return block;
}

/** A clear split is taken as read (same rule as the database); a guess is left for review. */
function assignName(person: HolderFields, raw: string): void {
  const name = titleCase(raw);
  const clear = splitFullName(name);
  const [first, paternal, maternal] = clear ?? suggestNameParts(name);
  for (const [field, value] of [
    ['first_names', first],
    ['last_name_1', paternal],
    ['last_name_2', maternal],
  ] as const) {
    if (value !== '') person[field] = read(value, clear !== null);
  }
}

function findHolderName(inline: string, block: readonly string[]): string | undefined {
  const candidates =
    inline !== ''
      ? [inline]
      : block.map((line) => line.replace(/^nombre(?: completo)?\s*:\s*/iu, ''));
  for (const candidate of candidates) {
    const clean = candidate.split(/\b(?:R\.?F\.?C\.?|DOMICILIO|C\.?P\.?)\s*:/iu)[0]?.trim() ?? '';
    const folded = fold(clean);
    if (clean !== '' && !OTHER_LABEL.test(folded) && !RFC_VALUE.test(folded) && NAME.test(clean)) {
      return clean;
    }
  }
  return undefined;
}

function findBlockRfc(inline: string, block: readonly string[]): string | undefined {
  const lines = inline === '' ? block : [inline, ...block];
  for (let i = 0; i < lines.length; i += 1) {
    const folded = fold(lines[i] ?? '');
    const match = RFC_LABEL.exec(folded);
    if (match === null) continue;
    const same = RFC_VALUE.exec(folded.slice(match.index + match[0].length))?.[1];
    if (same !== undefined) return same;
    const next = RFC_VALUE.exec(fold(lines[i + 1] ?? ''))?.[1];
    if (next !== undefined) return next;
  }
  return undefined;
}

function assignFourPartAddress(
  out: HolderFields,
  parts: readonly string[],
  postalCode: string | undefined,
): HolderFields {
  const colony = parts[1] ?? '';
  const municipality = parts[2] ?? '';
  const state = normalizeMexicanState(parts[3] ?? '', postalCode);
  if (colony !== '') out.colony = read(titleCase(colony), true);
  if (municipality !== '') out.municipality = read(titleCase(municipality), true);
  if (state !== undefined) out.state = read(state, true);
  out.country = read('México', true);
  return out;
}

function assignThreePartAddress(
  out: HolderFields,
  parts: readonly string[],
  postalCode: string | undefined,
): HolderFields {
  const colony = parts[1] ?? '';
  const third = parts[2] ?? '';
  if (colony !== '') out.colony = read(titleCase(colony), true);
  const asState = normalizeMexicanState(third, postalCode);
  const explicitState = asState !== undefined && fold(third) !== 'MEXICO';
  if (explicitState) {
    out.state = read(asState, true);
  } else {
    if (third !== '' && fold(third) !== 'MEXICO') out.municipality = read(titleCase(third), true);
    const fromCp = stateFromPostalCode(postalCode);
    if (fromCp !== undefined) out.state = read(fromCp, true);
  }
  out.country = read('México', true);
  return out;
}

function parseCommaAddress(raw: string, postalCode: string | undefined): HolderFields {
  const parts = raw
    .replace(POSTAL, '')
    .replace(/[,\s]+$/u, '')
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part !== '');
  if (parts.length < 2) return {};
  const out: HolderFields = streetLine(fold(parts[0] ?? ''));
  if (parts.length >= 4) return assignFourPartAddress(out, parts, postalCode);
  if (parts.length === 3) return assignThreePartAddress(out, parts, postalCode);
  return out;
}

function isStreetContinuation(line: string, holderName: string | undefined): boolean {
  if (line === '' || line === holderName) return false;
  const folded = fold(line);
  if (OTHER_LABEL.test(folded) || RFC_VALUE.test(folded) || /^\d+$/u.test(folded)) return false;
  return line.includes(',') || /\d/u.test(line);
}

function findBlockAddress(block: readonly string[], holderName: string | undefined): HolderFields {
  const cpIndex = block.findIndex((line) => POSTAL.test(fold(line)));
  if (cpIndex < 0) return {};
  const cpLine = block[cpIndex] ?? '';
  const postalCode = POSTAL.exec(fold(cpLine))?.[1];
  const prev = cpIndex > 0 ? (block[cpIndex - 1] ?? '') : '';
  const combined = isStreetContinuation(prev, holderName) ? `${prev}, ${cpLine}` : cpLine;
  const out: HolderFields = parseCommaAddress(combined, postalCode);
  if (postalCode !== undefined) out.postal_code = read(postalCode, true);
  const inferred = out.state === undefined ? stateFromPostalCode(postalCode) : undefined;
  if (inferred !== undefined) {
    out.state = read(inferred, true);
    out.country = read('México', true);
  }
  return out;
}

function parseDriverRow(row: string, target: string): 'masculino' | 'femenino' | undefined {
  const match = DRIVER_ROW.exec(row);
  if (match === null || (match[1] ?? '').trim() !== target) return undefined;
  if (match[2] === 'MASCULINO') return 'masculino';
  return match[2] === 'FEMENINO' ? 'femenino' : undefined;
}

function findMatchingDriverGender(
  all: readonly string[],
  holderName: string,
): 'masculino' | 'femenino' | undefined {
  const target = fold(holderName);
  for (let i = 0; i < all.length - 1; i += 1) {
    if (!DRIVER_HEADER.test(fold(all[i] ?? ''))) continue;
    const found = parseDriverRow(fold(all[i + 1] ?? ''), target);
    if (found !== undefined) return found;
  }
  return undefined;
}

function readExplicitHolderRfc(folded: string): string | undefined {
  const match = /^R\.?F\.?C\.? DEL CONTRATANTE\b\s*[:.]?\s*/u.exec(folded);
  return match === null ? undefined : RFC_VALUE.exec(folded.slice(match[0].length))?.[1];
}

function mergeHolderMatch(
  person: HolderFields,
  inline: string,
  block: readonly string[],
): string | undefined {
  const foundName = person.first_names === undefined ? findHolderName(inline, block) : undefined;
  if (foundName !== undefined) assignName(person, foundName);
  const rfc = person.rfc === undefined ? findBlockRfc(inline, block) : undefined;
  if (rfc !== undefined) person.rfc = read(rfc, rfcCheckDigitOk(rfc));
  if (person.postal_code === undefined && inline === '') {
    Object.assign(person, findBlockAddress(block, foundName));
  }
  return foundName;
}

/** Extracts policyholder name, RFC, address and (when matching) habitual-driver gender. */
export function extractPolicyHolder(all: readonly string[]): HolderFields | undefined {
  const person: HolderFields = {};
  let holderName: string | undefined;
  for (const [i, line] of all.entries()) {
    const folded = fold(line);
    const explicitRfc = readExplicitHolderRfc(folded);
    if (explicitRfc !== undefined) person.rfc ??= read(explicitRfc, rfcCheckDigitOk(explicitRfc));
    const label = HOLDER_LABEL.exec(folded);
    if (label === null) continue;
    const foundName = mergeHolderMatch(
      person,
      line.slice(label[0].length).trim(),
      holderBlock(all, i),
    );
    holderName ??= foundName;
  }
  const gender =
    holderName !== undefined && person.gender === undefined
      ? findMatchingDriverGender(all, holderName)
      : undefined;
  if (gender !== undefined) person.gender = read(gender, true);
  return Object.keys(person).length === 0 ? undefined : person;
}
