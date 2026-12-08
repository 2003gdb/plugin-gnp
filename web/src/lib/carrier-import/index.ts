// Public entry point for multi-carrier portfolio import parsers and E.164 phone normalization.
import { parseGnpCobranzaCsv } from './gnp/cobranza.ts';
import { parseGnpRenovacionesXlsx } from './gnp/renovaciones.ts';
import type { ParseFileOptions, ParsedCarrierFileResult } from './types.ts';

export type {
  CanonicalChannel,
  CanonicalLine,
  CanonicalReceiptObservation,
  CanonicalReceiptStatus,
  CanonicalRenewalObservation,
  CanonicalRenewalStatus,
  CarrierId,
  CarrierReportKind,
  CurrencyCode,
  DetectionMode,
  GuardrailCode,
  HeaderMappingEntry,
  HeaderMappingProposal,
  MappingConfidence,
  MoneyCentavos,
  ParseFileOptions,
  ParsedCarrierFileResult,
  ParseStats,
  Read,
  ReceiptReportKind,
  RowError,
} from './types.ts';

export {
  escapeCsvFormulaCell,
  MAX_CSV_BYTES,
  MAX_CSV_ROWS,
  parseCsv,
  type CsvErrorCode,
  type ParsedCsvResult,
  type ParsedCsvRow,
  type ParsedCsvSuccess,
} from './csv.ts';

export {
  computeHeaderSignature,
  detectCarrierReport,
  type DetectCarrierReportParams,
  type DetectionResult,
  type SourceFileKind,
} from './detector.ts';

export { sha256Hex } from './hash.ts';

export {
  normalizePhoneE164,
  phoneMatchKeys,
  toWhatsAppUrlDigits,
  type PhoneErrorCode,
} from './phone.ts';

export {
  calendarDaysBetween,
  isScientificNotation,
  nameTokenSetKey,
  normalizeChannel,
  normalizeHeaderKey,
  normalizeLine,
  normalizeNameKey,
  normalizeRenewalStatus,
  normalizeStatusText,
  parseCalendarDate,
  parseGnpFolio,
  parseGnpPolicyNumber,
  parseMoneyCentavos,
  parseOptionalGnpRenewalPolicy,
} from './values.ts';

export { parseGnpCobranzaCsv } from './gnp/cobranza.ts';
export { MAX_XLSX_BYTES, MAX_XLSX_ROWS, parseGnpRenovacionesXlsx } from './gnp/renovaciones.ts';

function isZipMagicBytes(bytes: Uint8Array): boolean {
  return (
    bytes.byteLength >= 4 &&
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    bytes[2] === 0x03 &&
    bytes[3] === 0x04
  );
}

function looksLikeXlsx(input: Uint8Array | string, fileName: string | undefined): boolean {
  if (typeof input !== 'string' && isZipMagicBytes(input)) return true;
  return fileName?.toLowerCase().endsWith('.xlsx') === true;
}

/**
 * Unified multi-carrier file parser entry point.
 * Dispatches `.xlsx` workbooks and `.csv` exports to the appropriate carrier parser.
 */
export async function parseCarrierFile(
  input: Uint8Array | string,
  options?: ParseFileOptions,
): Promise<ParsedCarrierFileResult> {
  if (looksLikeXlsx(input, options?.fileName)) {
    const bytes = typeof input === 'string' ? new TextEncoder().encode(input) : input;
    return parseGnpRenovacionesXlsx(bytes, options);
  }
  return Promise.resolve(parseGnpCobranzaCsv(input, options));
}
