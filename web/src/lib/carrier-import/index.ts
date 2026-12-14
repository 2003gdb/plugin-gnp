// Public entry point for multi-carrier portfolio import and E.164 phone normalization.
export type {
  CanonicalChannel,
  CanonicalIssuedPolicyObservation,
  CanonicalLine,
  CanonicalPolicyCancellationObservation,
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

export type { CarrierSpec, FieldSpec, ReportSpec, SourceFileKind } from './spec.ts';

export {
  escapeCsvFormulaCell,
  MAX_CSV_BYTES,
  MAX_CSV_ROWS,
  parseCsv,
  type CsvErrorCode,
  type ParsedCsvResult,
  type ParsedCsvRow,
  type ParsedCsvSuccess,
} from './core/csv.ts';

export { locateTable, type LocateTableOptions, type LocateTableResult } from './core/header-row.ts';
export { MAX_XLSX_BYTES, MAX_XLSX_ROWS } from './core/read-xlsx.ts';
export { sha256Hex } from './core/hash.ts';

export {
  normalizePhoneE164,
  phoneMatchKeys,
  toWhatsAppUrlDigits,
  type PhoneErrorCode,
} from './core/phone.ts';

export {
  calendarDaysBetween,
  isScientificNotation,
  nameTokenSetKey,
  normalizeChannel,
  normalizeHeaderKey,
  normalizeLine,
  normalizeNameKey,
  normalizeStatusText,
  parseCalendarDate,
  parseMoneyCentavos,
} from './core/values.ts';

export {
  computeHeaderSignature,
  detectCarrierReport,
  type DetectCarrierReportParams,
  type DetectionResult,
} from './detect.ts';

export { CARRIERS, findReport } from './registry.ts';
export { parseCarrierFile } from './parse.ts';

export { parseGnpCobranzaCsv, parseGnpRenovacionesXlsx } from './carriers/gnp/entry.ts';
export {
  parseGnpFolio,
  parseGnpPolicyNumber,
  parseOptionalGnpRenewalPolicy,
} from './carriers/gnp/ids.ts';
export { normalizeRenewalStatus } from './carriers/gnp/status.ts';
