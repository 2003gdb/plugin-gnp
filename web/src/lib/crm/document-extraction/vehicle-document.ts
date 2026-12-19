// Fiscal identifiers and invoice dates also appear on vehicle invoices, so only fields with a
// vehicle label are considered. Adjacent labels delimit values in multi-column documents.
import { findMexicanStateMention, normalizeMexicanState } from './mexico-states';
import { fold, titleCase } from './text';
import { read, type ReadFields, type ReadValue, type VehicleField } from './types';
import { findVin } from './vin';

const LABELS =
  /\b(?:(?:NUMERO|NO\.?|NUM\.?)\s+(?:DE\s+)?)?(?:PLACAS?|MOTOR|NIV|VIN|SERIE|MARCA|SUBMARCA|VERSION|A[ÑN]O(?: MODELO)?|MODELO|LINEA|TIPO|CLASE|COLOR|CLAVE VEHICULAR|CILINDROS|COMBUSTIBLE|ORIGEN|RFC|FOLIO|CAPACIDAD|PUERTAS|PROPIETARIO|PASAJEROS|ENTIDAD(?: FEDERATIVA)?|ESTADO)\b/gu;
const FIELD: Readonly<Partial<Record<string, VehicleField>>> = {
  VIN: 'vin',
  NIV: 'vin',
  SERIE: 'vin',
  PLACA: 'plates',
  PLACAS: 'plates',
  MOTOR: 'engine_number',
  AÑO: 'model_year',
  ANO: 'model_year',
  MODELO: 'model_year',
  'AÑO MODELO': 'model_year',
  'ANO MODELO': 'model_year',
  MARCA: 'brand',
  VERSION: 'version',
  ENTIDAD: 'circulation_state',
  'ENTIDAD FEDERATIVA': 'circulation_state',
  ESTADO: 'circulation_state',
};

function vehicleValue(field: VehicleField, value: string): ReadValue | undefined {
  if (field === 'circulation_state') {
    const state = normalizeMexicanState(value);
    return state === undefined ? undefined : read(state, true);
  }
  if (field === 'brand')
    return /\p{L}/u.test(value) ? read(titleCase(value.slice(0, 80)), true) : undefined;
  if (field === 'version') return read(value.slice(0, 120), true);
  if (field === 'model_year') {
    const year = /^(19\d{2}|20\d{2})(?:\s|$)/u.exec(value)?.[1];
    return year === undefined ? undefined : read(year, true);
  }
  const code = /^[A-Z0-9]+(?:-[A-Z0-9]+)*/u.exec(value)?.[0] ?? '';
  if (!/\d/u.test(code)) return undefined;
  if (field === 'vin') return findVin(`NIV ${code}`);
  const maxLength = field === 'engine_number' ? 40 : 12;
  return code.length >= 4 && code.length <= maxLength ? read(code, true) : undefined;
}

export function readVehicleDocument(raw: string): ReadFields<VehicleField> {
  const text = fold(raw);
  const labels = [...text.matchAll(LABELS)];
  const out: ReadFields<VehicleField> = {};
  for (const [i, match] of labels.entries()) {
    const label = match[0].replace(/^(?:NUMERO|NO\.?|NUM\.?)\s+(?:DE\s+)?/u, '');
    const field = FIELD[label];
    if (field === undefined || out[field] !== undefined) continue;
    if (
      field === 'version' &&
      /CFDI|COMPROBANTE FISCAL|TIMBRE FISCAL/u.test(
        text.slice(text.lastIndexOf('\n', match.index) + 1, match.index),
      )
    )
      continue;
    const content = text.slice(match.index + match[0].length, labels[i + 1]?.index);
    const value = content
      .replace(/^[\s:|.#°º-]+/u, '')
      .split(/[\n|;]/u)[0]
      ?.trim();
    if (value === undefined || value === '') continue;
    const proposed = vehicleValue(field, value);
    if (proposed !== undefined) out[field] = proposed;
  }
  if (out.circulation_state === undefined) {
    const header = text.split('\n').slice(0, 6).join('\n');
    const state = findMexicanStateMention(header);
    if (state !== undefined) out.circulation_state = read(state, false);
  }
  return out;
}
