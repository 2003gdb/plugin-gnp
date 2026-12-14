// Helpers shared by the Quálitas report specs.
import type { FieldSpec } from '../../../spec.ts';

/** Footer rows that end the data (`FECHA DE GENERACIÓN`, totals, legends). */
export const END_MARKERS: readonly string[] = [
  'FECHA DE GENERACION',
  'DISTRIBUIDO',
  'TOTAL DE',
  'PRIMA TOTAL:',
  'PRIMA NETA:',
  'COBERTURAS',
  'FORMAS DE PAGO',
];

/** A column recognized only by its exact header (Quálitas headers never move, so no aliases). */
export function field(canonicalField: string, exactHeader: string): FieldSpec {
  return { canonicalField, exactHeader, aliases: [], critical: true };
}
