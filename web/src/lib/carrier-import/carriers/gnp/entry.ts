// GNP-scoped entry points: same pipeline as `parseCarrierFile`, restricted to GNP reports.
import { parseCsvFile, parseXlsxFile } from '../../parse.ts';
import type { ParseFileOptions, ParsedCarrierFileResult } from '../../types.ts';

/** Parses a GNP Cobranza CSV (`Pólizas pendientes`, `pagadas` or `canceladas`). */
export function parseGnpCobranzaCsv(
  input: Uint8Array | string,
  options?: ParseFileOptions,
): ParsedCarrierFileResult {
  return parseCsvFile(input, { carrierHint: 'gnp', ...options });
}

/** Parses a GNP Renovaciones Autos `.xlsx` (`Lista_previos_renovacion.xlsx`). */
export function parseGnpRenovacionesXlsx(
  input: Uint8Array,
  options?: ParseFileOptions,
): Promise<ParsedCarrierFileResult> {
  return parseXlsxFile(input, { carrierHint: 'gnp', ...options });
}
