// Vehicle extraction for readPolicy: supports inline labels, tabular headers (GNP) and VIN fallback.
import { realPlateKey } from '../vehicle-status';
import { normalizeMexicanState } from './mexico-states';
import { titleCase } from './text';
import { read, type ReadFields, type ReadValue, type VehicleField } from './types';
import { findVin } from './vin';
import { vinBrand, vinModelYear } from './vin-info';

const VEHICLE_START = /^(?:VEHICULO ASEGURADO|DATOS DEL VEHICULO)\b/u;
const VEHICLE_END =
  /^(?:CONSIDERACIONES|DESGLOSE DE COBERTURAS|COBERTURAS\b|CONDUCTOR HABITUAL|DETALLE DE PRIMA|INFORMACION ADICIONAL|AGENTE\b|OBSERVACIONES\b)/u;

// One word, except the few two-word brands; labels on the same line must not join the brand.
const BRAND = /MERCEDES[ -]BENZ|ALFA ROMEO|LAND ROVER|GREAT WALL|[A-Z][A-Z-]{1,20}/u;
const COLUMN_LABEL = /^(?:TIPO|MODELO|SUBMARCA|VERSION|ANO|AÑO|SERIE|PLACAS|DESCRIPCION)$/u;
const YEAR_TOKEN = /^(?:19[89]\d|20[0-3]\d)$/u;
const PLATE_TOKEN = /^[A-Z0-9][A-Z0-9-]{4,8}$/u;
const ENGINE_TOKEN = /^[A-Z0-9][A-Z0-9-]{4,24}$/u;

function labelled(text: string, label: RegExp, value: RegExp): string | undefined {
  const m = new RegExp(`(?:${label.source})\\s*[:.]?\\s*(${value.source})`, 'u').exec(text);
  return m?.[1]?.trim();
}

function vehicleSection(all: readonly string[]): string[] | undefined {
  const start = all.findIndex((line) => VEHICLE_START.test(line));
  if (start < 0) return undefined;
  const section: string[] = [];
  for (let i = start + 1; i < all.length && section.length < 20; i += 1) {
    const line = all[i] ?? '';
    if (VEHICLE_END.test(line)) break;
    section.push(line);
  }
  return section;
}

/** The brand after its label; when the label row is a table header, the first word of the row below. */
function readBrand(text: string): ReadValue | undefined {
  const same = labelled(text, /\bMARCA\b/u, BRAND);
  if (same === undefined) return undefined;
  if (!COLUMN_LABEL.test(same)) return read(titleCase(same), true);
  const below = /\bMARCA\b[^\n]*\n([^\n]*)/u.exec(text)?.[1] ?? '';
  const word = new RegExp(`^(?:${BRAND.source})`, 'u').exec(below)?.[0];
  return word === undefined || COLUMN_LABEL.test(word) ? undefined : read(titleCase(word), false);
}

function isPlateCandidate(token: string): boolean {
  return (
    PLATE_TOKEN.test(token) &&
    /\d/u.test(token) &&
    !YEAR_TOKEN.test(token) &&
    realPlateKey(token) !== null
  );
}

function isEngineCandidate(token: string): boolean {
  return ENGINE_TOKEN.test(token) && /\d/u.test(token) && token.length !== 17;
}

function consumePlateTokens(
  tokens: readonly string[],
  start: number,
): { readonly plate?: ReadValue; readonly next: number } {
  if (tokens[start] === 'EN' && tokens[start + 1] === 'TRAMITE') return { next: start + 2 };
  const token = tokens[start] ?? '';
  if (isPlateCandidate(token)) return { plate: read(token, true), next: start + 1 };
  if (token !== '' && realPlateKey(token) === null) return { next: start + 1 };
  return { next: start };
}

/** Parses tabular vehicle spec rows like `Modelo Placas Motor` / `2014 LUL934A J35Z84061841`. */
function readTabularSpec(
  lines: readonly string[],
): Pick<ReadFields<VehicleField>, 'model_year' | 'plates' | 'engine_number'> {
  const at = lines.findIndex((line) => /\bMODELO\b/u.test(line) && /\bPLACAS?\b/u.test(line));
  const row = at < 0 ? '' : (lines[at + 1] ?? '');
  if (row === '') return {};
  const tokens = row.split(/\s+/u).filter((token) => token !== '');
  const first = tokens[0] ?? '';
  const hasYear = YEAR_TOKEN.test(first);
  const plateResult = consumePlateTokens(tokens, hasYear ? 1 : 0);
  const engine = /\bMOTOR\b/u.test(lines[at] ?? '') ? (tokens[plateResult.next] ?? '') : '';
  return {
    ...(hasYear ? { model_year: read(first, true) } : {}),
    ...(plateResult.plate === undefined ? {} : { plates: plateResult.plate }),
    ...(isEngineCandidate(engine) ? { engine_number: read(engine, true) } : {}),
  };
}

function readDescription(
  section: readonly string[] | undefined,
  fullText: string,
): ReadValue | undefined {
  if (section !== undefined) {
    const headerAt = section.findIndex((line) => /^DESCRIPCION(?:\s+CATEGORIA)?$/u.test(line));
    const value = headerAt >= 0 ? (section[headerAt + 1] ?? '') : '';
    if (value !== '' && !/^(?:SERIE|MODELO|PLACAS?|MOTOR|USO|PROCEDENCIA)\b/u.test(value)) {
      return read(titleCase(value), false);
    }
  }
  const source = section === undefined ? fullText : section.join('\n');
  const desc = labelled(
    source,
    /DESCRIPCION(?: DEL VEHICULO)?|\bVEHICULO\b/u,
    /[A-Z0-9][A-Z0-9 .,/-]{3,80}/u,
  );
  return desc === undefined ? undefined : read(titleCase(desc), false);
}

function readCirculationState(
  scopeText: string,
  holderState: string | undefined,
): ReadValue | undefined {
  const explicit = labelled(
    scopeText,
    /\bCIRCULA EN|\bESTADO (?:DONDE )?CIRCULA/u,
    /[A-ZÑ .]{3,40}/u,
  );
  if (explicit !== undefined) {
    const normalized = normalizeMexicanState(explicit);
    return normalized === undefined ? read(titleCase(explicit), false) : read(normalized, true);
  }
  return holderState === undefined ? undefined : read(holderState, false);
}

function readInlineCodes(
  scopeText: string,
): Pick<ReadFields<VehicleField>, 'plates' | 'engine_number' | 'model_year'> {
  const out: Pick<ReadFields<VehicleField>, 'plates' | 'engine_number' | 'model_year'> = {};
  const plates = labelled(scopeText, /PLACAS?/u, /[A-Z0-9][A-Z0-9-]{4,9}/u);
  if (plates !== undefined && /\d/u.test(plates) && realPlateKey(plates) !== null) {
    out.plates = read(plates, true);
  }
  const engine = labelled(scopeText, /\b(?:NO\.?\s+DE\s+)?MOTOR\b/u, ENGINE_TOKEN);
  if (engine !== undefined && isEngineCandidate(engine)) out.engine_number = read(engine, true);
  const year = labelled(scopeText, /\bMODELO|\bANO MODELO/u, /(?:19[89]\d|20[0-3]\d)\b/u);
  if (year !== undefined) out.model_year = read(year, true);
  return out;
}

/** Model year and brand from the VIN when the document did not say them. */
export function applyVinFallbacks(out: ReadFields<VehicleField>, vin: ReadValue | undefined): void {
  if (vin === undefined) return;
  if (out.model_year === undefined) {
    const year = vinModelYear(vin.value);
    if (year !== undefined) out.model_year = read(year, false);
  }
  if (out.brand === undefined) {
    const brand = vinBrand(vin.value);
    if (brand !== undefined) out.brand = read(brand, vin.status === 'leido');
  }
}

/** Extracts vehicle fields from a folded policy, using the vehicle section when present. */
export function extractPolicyVehicle(
  all: readonly string[],
  holderState: string | undefined,
): ReadFields<VehicleField> {
  const section = vehicleSection(all);
  const scopeLines = section ?? all;
  const scopeText = scopeLines.join('\n');
  const fullText = all.join('\n');
  const out: ReadFields<VehicleField> = {
    ...readInlineCodes(scopeText),
    ...readTabularSpec(scopeLines),
  };
  const vin = findVin(scopeText) ?? findVin(fullText);
  if (vin !== undefined) out.vin = vin;
  const description = readDescription(section, fullText);
  if (description !== undefined) out.description = description;
  const brand = readBrand(scopeText) ?? readBrand(fullText);
  if (brand !== undefined) out.brand = brand;
  applyVinFallbacks(out, vin);
  const circulationState = readCirculationState(scopeText, holderState);
  if (circulationState !== undefined) out.circulation_state = circulationState;
  return out;
}
