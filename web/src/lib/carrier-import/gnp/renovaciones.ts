// Parser for GNP Renovaciones Autos `.xlsx` export (`Lista_previos_renovacion.xlsx`).
// Tolerates minimal Apache POI workbooks without default styles and trims 30-char padded values.
import ExcelJS from 'exceljs';
import type { Worksheet } from 'exceljs';
import { computeHeaderSignature, detectCarrierReport, type DetectionResult } from '../detector.ts';
import { sha256Hex } from '../hash.ts';
import type {
  CanonicalRenewalObservation,
  CurrencyCode,
  GuardrailCode,
  HeaderMappingProposal,
  ParseFileOptions,
  ParsedCarrierFileResult,
  ParseStats,
  RowError,
} from '../types.ts';
import {
  nameTokenSetKey,
  normalizeChannel,
  normalizeHeaderKey,
  normalizeNameKey,
  normalizeRenewalStatus,
  normalizeStatusText,
  parseCalendarDate,
  parseGnpPolicyNumber,
  parseMoneyCentavos,
  parseOptionalGnpRenewalPolicy,
} from '../values.ts';

export const MAX_XLSX_BYTES = 15 * 1024 * 1024;
export const MAX_XLSX_ROWS = 50_000;

const SAMPLE_ROW_LIMIT = 25;

interface ExtractedSheetRow {
  readonly rowNumber: number;
  readonly values: readonly string[];
}

function emptyStats(totalDataRows = 0): ParseStats {
  return {
    totalDataRows,
    parsedRows: 0,
    skippedRows: 0,
    errorCount: 0,
    duplicateFolioCount: 0,
  };
}

function buildFileErrorResult(fileSha256: string, fileError: string): ParsedCarrierFileResult {
  return {
    carrier: null,
    reportKind: null,
    detectionMode: 'unrecognized',
    proposedMapping: [],
    headerSignature: '',
    fileSha256,
    receipts: [],
    renewals: [],
    rowErrors: [],
    guardrails: [],
    stats: emptyStats(0),
    fileError,
  };
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function formatUtcIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function extractObjectCellText(obj: Record<string, unknown>): string {
  const richText = obj['richText'];
  if (Array.isArray(richText)) {
    return richText
      .map((part: unknown) =>
        isRecord(part) && typeof part['text'] === 'string' ? part['text'] : '',
      )
      .join('');
  }
  if ('result' in obj) return extractCellText(obj['result']);
  if ('text' in obj) return extractCellText(obj['text']);
  return '';
}

function formatNumberCell(value: number): string {
  if (!Number.isFinite(value)) return '';
  return Number.isInteger(value) ? String(value) : String(Number(value.toFixed(6)));
}

/** Extracts raw text directly from `cell.value` (avoids ExcelJS `cell.text` crashes on minimal POI styles). */
function extractCellText(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return formatUtcIsoDate(value);
  if (typeof value === 'string') return value;
  if (typeof value === 'number') return formatNumberCell(value);
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  return isRecord(value) ? extractObjectCellText(value) : '';
}

function readRowValues(worksheet: Worksheet, rowNumber: number, columnCount: number): string[] {
  const row = worksheet.getRow(rowNumber);
  const values: string[] = [];
  for (let col = 1; col <= columnCount; col += 1) {
    values.push(extractCellText(row.getCell(col).value));
  }
  return values;
}

function extractWorksheetRows(worksheet: Worksheet):
  | {
      readonly ok: true;
      readonly headers: readonly string[];
      readonly rows: readonly ExtractedSheetRow[];
    }
  | { readonly ok: false; readonly code: 'too_many_rows' } {
  const columnCount = worksheet.columnCount;
  const rowCount = worksheet.rowCount;
  let headers: string[] | null = null;
  const rows: ExtractedSheetRow[] = [];

  for (let rowNumber = 1; rowNumber <= rowCount; rowNumber += 1) {
    const values = readRowValues(worksheet, rowNumber, columnCount);
    if (values.every((v) => v.trim() === '')) continue;

    if (headers === null) {
      headers = values.map((h) => h.trim());
      continue;
    }
    if (rows.length >= MAX_XLSX_ROWS) return { ok: false, code: 'too_many_rows' };
    rows.push({ rowNumber, values });
  }

  return { ok: true, headers: headers ?? [], rows };
}

function resolveColumnIndices(
  headers: readonly string[],
  mapping: HeaderMappingProposal,
): ReadonlyMap<string, number> {
  const normToIndex = new Map<string, number>();
  headers.forEach((header, idx) => {
    const key = normalizeHeaderKey(header);
    if (!normToIndex.has(key)) normToIndex.set(key, idx);
  });

  const fieldToIndex = new Map<string, number>();
  for (const entry of mapping) {
    const exactIdx = headers.indexOf(entry.matchedHeader);
    if (exactIdx !== -1) {
      fieldToIndex.set(entry.canonicalField, exactIdx);
      continue;
    }
    const normIdx = normToIndex.get(normalizeHeaderKey(entry.matchedHeader));
    if (normIdx !== undefined) {
      fieldToIndex.set(entry.canonicalField, normIdx);
    }
  }
  return fieldToIndex;
}

function buildMappingFromConfirmed(
  confirmedMapping: Readonly<Record<string, string>>,
): HeaderMappingProposal {
  return Object.entries(confirmedMapping).map(([canonicalField, matchedHeader]) => ({
    canonicalField,
    matchedHeader,
    confidence: 'exact' as const,
  }));
}

function buildRawRow(
  headers: readonly string[],
  values: readonly string[],
): Readonly<Record<string, string>> {
  const out: Record<string, string> = {};
  for (let i = 0; i < headers.length; i += 1) {
    const header = headers[i];
    if (header !== undefined && header !== '') {
      out[header] = values[i] ?? '';
    }
  }
  return out;
}

function cellValue(
  row: ExtractedSheetRow,
  indices: ReadonlyMap<string, number>,
  field: string,
): string {
  const idx = indices.get(field);
  if (idx === undefined) return '';
  return row.values[idx] ?? '';
}

function trimmedOrNull(value: string): string | null {
  const trimmed = value.trim();
  return trimmed !== '' ? trimmed : null;
}

interface OptionalPremiumInput {
  readonly raw: string;
  readonly rowNumber: number;
  readonly column: string;
  readonly errors: RowError[];
}

function parseOptionalPremium(input: OptionalPremiumInput): {
  readonly centavos: number | null;
  readonly currency: CurrencyCode | null;
} {
  const trimmed = input.raw.trim();
  if (trimmed === '') return { centavos: null, currency: null };
  const parsed = parseMoneyCentavos(trimmed);
  if (!parsed.ok) {
    input.errors.push({ row: input.rowNumber, column: input.column, code: parsed.code });
    return { centavos: null, currency: null };
  }
  return { centavos: parsed.value.centavos, currency: parsed.value.currency };
}

interface RenewalRowOutcome {
  readonly observation: CanonicalRenewalObservation | null;
  readonly errors: readonly RowError[];
  readonly hasScientificNotation: boolean;
}

interface ValidatedRenewalCore {
  readonly policyholderName: string;
  readonly policyNumber: string;
  readonly renewedPolicyNumber: string | null;
  readonly coverageStartDate: string;
  readonly coverageEndDate: string;
  readonly rawCarrierStatus: string;
  readonly previousPremiumCentavos: number | null;
  readonly newPremiumCentavos: number | null;
  readonly currency: CurrencyCode;
}

function validateRenewalPolicies(
  row: ExtractedSheetRow,
  indices: ReadonlyMap<string, number>,
  errors: RowError[],
): {
  readonly policyNumber: string | null;
  readonly renewedPolicyNumber: string | null;
  readonly renewedValid: boolean;
  readonly hasScientificNotation: boolean;
} {
  let hasScientificNotation = false;
  const policy = parseGnpPolicyNumber(cellValue(row, indices, 'policyNumber'));
  if (!policy.ok) {
    errors.push({ row: row.rowNumber, column: 'policyNumber', code: policy.code });
    if (policy.code === 'scientific_notation_corrupted') hasScientificNotation = true;
  }
  const renewed = parseOptionalGnpRenewalPolicy(cellValue(row, indices, 'renewedPolicyNumber'));
  if (!renewed.ok) {
    errors.push({ row: row.rowNumber, column: 'renewedPolicyNumber', code: renewed.code });
    if (renewed.code === 'scientific_notation_corrupted') hasScientificNotation = true;
  }
  return {
    policyNumber: policy.ok ? policy.value : null,
    renewedPolicyNumber: renewed.ok ? renewed.value : null,
    renewedValid: renewed.ok,
    hasScientificNotation,
  };
}

function validateRenewalDates(
  row: ExtractedSheetRow,
  indices: ReadonlyMap<string, number>,
  errors: RowError[],
): { readonly startDate: string | null; readonly endDate: string | null } {
  const start = parseCalendarDate(cellValue(row, indices, 'coverageStartDate'));
  if (!start.ok) {
    errors.push({ row: row.rowNumber, column: 'coverageStartDate', code: start.code });
  }
  const end = parseCalendarDate(cellValue(row, indices, 'coverageEndDate'));
  if (!end.ok) {
    errors.push({ row: row.rowNumber, column: 'coverageEndDate', code: end.code });
  }
  return {
    startDate: start.ok ? start.value : null,
    endDate: end.ok ? end.value : null,
  };
}

function validateRenewalCore(
  row: ExtractedSheetRow,
  indices: ReadonlyMap<string, number>,
): {
  readonly core: ValidatedRenewalCore | null;
  readonly errors: readonly RowError[];
  readonly hasScientificNotation: boolean;
} {
  const errors: RowError[] = [];
  const policyholderName = cellValue(row, indices, 'policyholderName').trim();
  if (policyholderName === '') {
    errors.push({ row: row.rowNumber, column: 'policyholderName', code: 'empty' });
  }
  const policies = validateRenewalPolicies(row, indices, errors);
  const dates = validateRenewalDates(row, indices, errors);
  const rawCarrierStatus = normalizeStatusText(cellValue(row, indices, 'rawStatus'));
  if (rawCarrierStatus === '') {
    errors.push({ row: row.rowNumber, column: 'rawStatus', code: 'empty' });
  }
  const prevPremium = parseOptionalPremium({
    raw: cellValue(row, indices, 'previousPremium'),
    rowNumber: row.rowNumber,
    column: 'previousPremium',
    errors,
  });
  const newPremium = parseOptionalPremium({
    raw: cellValue(row, indices, 'newPremium'),
    rowNumber: row.rowNumber,
    column: 'newPremium',
    errors,
  });

  if (
    errors.length > 0 ||
    policies.policyNumber === null ||
    dates.startDate === null ||
    dates.endDate === null
  ) {
    return { core: null, errors, hasScientificNotation: policies.hasScientificNotation };
  }

  return {
    core: {
      policyholderName,
      policyNumber: policies.policyNumber,
      renewedPolicyNumber: policies.renewedPolicyNumber,
      coverageStartDate: dates.startDate,
      coverageEndDate: dates.endDate,
      rawCarrierStatus,
      previousPremiumCentavos: prevPremium.centavos,
      newPremiumCentavos: newPremium.centavos,
      currency: newPremium.currency ?? prevPremium.currency ?? 'MXN',
    },
    errors: [],
    hasScientificNotation: false,
  };
}

function parseRenewalRow(
  row: ExtractedSheetRow,
  headers: readonly string[],
  indices: ReadonlyMap<string, number>,
): RenewalRowOutcome {
  const validated = validateRenewalCore(row, indices);
  if (validated.core === null) {
    return {
      observation: null,
      errors: validated.errors,
      hasScientificNotation: validated.hasScientificNotation,
    };
  }
  const { core } = validated;
  const rawChannel = cellValue(row, indices, 'channel').trim();

  return {
    observation: {
      carrier: 'gnp',
      reportKind: 'renewals',
      lineOfBusiness: 'autos',
      policyholderName: core.policyholderName,
      policyholderNameKey: normalizeNameKey(core.policyholderName),
      policyholderNameTokens: nameTokenSetKey(core.policyholderName),
      vehicleDescription: trimmedOrNull(cellValue(row, indices, 'vehicleDescription')),
      lowMileageBadge: trimmedOrNull(cellValue(row, indices, 'lowMileageBadge')),
      coverageStartDate: core.coverageStartDate,
      coverageEndDate: core.coverageEndDate,
      status: normalizeRenewalStatus(core.rawCarrierStatus),
      rawCarrierStatus: core.rawCarrierStatus,
      rejectionReason: trimmedOrNull(cellValue(row, indices, 'rejectionReason')),
      policyNumber: core.policyNumber,
      policyVersion: trimmedOrNull(cellValue(row, indices, 'policyVersion')),
      paymentFrequency: trimmedOrNull(cellValue(row, indices, 'paymentFrequency')),
      channel: normalizeChannel(rawChannel),
      rawChannel,
      previousPremiumCentavos: core.previousPremiumCentavos,
      newPremiumCentavos: core.newPremiumCentavos,
      currency: core.currency,
      renewedPolicyNumber: core.renewedPolicyNumber,
      isAdditionalContribution: false,
      sourceRowNumber: row.rowNumber,
      rawRow: buildRawRow(headers, row.values),
    },
    errors: [],
    hasScientificNotation: false,
  };
}

function resolveParsePlan(
  detection: DetectionResult,
  options: ParseFileOptions | undefined,
):
  | {
      readonly kind: 'ready';
      readonly mapping: HeaderMappingProposal;
      readonly usedFallback: boolean;
    }
  | { readonly kind: 'halt' } {
  if (options?.confirmedMapping !== undefined && options.confirmedReportKind === 'renewals') {
    return {
      kind: 'ready',
      mapping: buildMappingFromConfirmed(options.confirmedMapping),
      usedFallback: detection.detectionMode !== 'exact',
    };
  }
  if (detection.detectionMode === 'exact' && detection.reportKind === 'renewals') {
    return {
      kind: 'ready',
      mapping: detection.proposedMapping,
      usedFallback: false,
    };
  }
  return { kind: 'halt' };
}

function parseAllRenewalRows(
  rows: readonly ExtractedSheetRow[],
  headers: readonly string[],
  indices: ReadonlyMap<string, number>,
): {
  readonly renewals: readonly CanonicalRenewalObservation[];
  readonly rowErrors: readonly RowError[];
  readonly hasScientificNotation: boolean;
  readonly skippedRows: number;
} {
  const renewals: CanonicalRenewalObservation[] = [];
  const rowErrors: RowError[] = [];
  let hasScientificNotation = false;
  let skippedRows = 0;

  for (const row of rows) {
    const outcome = parseRenewalRow(row, headers, indices);
    if (outcome.hasScientificNotation) hasScientificNotation = true;
    if (outcome.observation === null) {
      rowErrors.push(...outcome.errors);
      skippedRows += 1;
      continue;
    }
    renewals.push(outcome.observation);
  }

  return { renewals, rowErrors, hasScientificNotation, skippedRows };
}

async function loadFirstWorksheet(
  input: Uint8Array,
): Promise<
  | { readonly ok: true; readonly worksheet: Worksheet | undefined }
  | { readonly ok: false; readonly code: string }
> {
  if (input.byteLength > MAX_XLSX_BYTES) return { ok: false, code: 'file_too_large' };
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(toArrayBuffer(input));
  } catch {
    return { ok: false, code: 'invalid_xlsx' };
  }
  return { ok: true, worksheet: workbook.worksheets[0] };
}

function buildHaltRenewalResult(params: {
  readonly detection: DetectionResult;
  readonly headerSignature: string;
  readonly fileSha256: string;
  readonly totalDataRows: number;
}): ParsedCarrierFileResult {
  const guardrails: GuardrailCode[] = [];
  if (params.detection.detectionMode === 'fallback_needs_confirmation') {
    guardrails.push('header_fallback_used');
  }
  if (params.totalDataRows === 0) guardrails.push('empty_report');
  return {
    carrier: params.detection.carrier,
    reportKind: params.detection.reportKind,
    detectionMode: params.detection.detectionMode,
    proposedMapping: params.detection.proposedMapping,
    headerSignature: params.headerSignature,
    fileSha256: params.fileSha256,
    receipts: [],
    renewals: [],
    rowErrors: [],
    guardrails,
    stats: emptyStats(params.totalDataRows),
  };
}

function collectRenewalGuardrails(params: {
  readonly usedFallback: boolean;
  readonly totalDataRows: number;
  readonly hasScientificNotation: boolean;
  readonly errorCount: number;
}): readonly GuardrailCode[] {
  const guardrails: GuardrailCode[] = [];
  if (params.usedFallback) guardrails.push('header_fallback_used');
  if (params.totalDataRows === 0) guardrails.push('empty_report');
  if (params.hasScientificNotation) guardrails.push('scientific_notation_corrupted');
  if (params.errorCount > 0) guardrails.push('partial_row_errors');
  return guardrails;
}

const EMPTY_DETECTION: DetectionResult = {
  carrier: null,
  reportKind: null,
  detectionMode: 'unrecognized',
  proposedMapping: [],
  headerSignature: '',
};

/**
 * Parses a GNP Renovaciones Autos `.xlsx` workbook (`Lista_previos_renovacion.xlsx`).
 * Handles minimal Apache POI workbooks, trims 30-char padded payment frequencies,
 * treats `'0'` in `Póliza renovada` as `null`, and isolates row-level errors without PII.
 */
export async function parseGnpRenovacionesXlsx(
  input: Uint8Array,
  options?: ParseFileOptions,
): Promise<ParsedCarrierFileResult> {
  const fileSha256 = sha256Hex(input);
  const loaded = await loadFirstWorksheet(input);
  if (!loaded.ok) return buildFileErrorResult(fileSha256, loaded.code);
  if (loaded.worksheet === undefined) {
    return buildHaltRenewalResult({
      detection: EMPTY_DETECTION,
      headerSignature: '',
      fileSha256,
      totalDataRows: 0,
    });
  }

  const extracted = extractWorksheetRows(loaded.worksheet);
  if (!extracted.ok) return buildFileErrorResult(fileSha256, extracted.code);

  const headerSignature = computeHeaderSignature(extracted.headers);
  const detection = detectCarrierReport({
    headers: extracted.headers,
    sampleRows: extracted.rows.slice(0, SAMPLE_ROW_LIMIT).map((r) => r.values),
    fileKind: 'xlsx',
    ...(options?.carrierHint !== undefined ? { carrierHint: options.carrierHint } : {}),
  });

  const plan = resolveParsePlan(detection, options);
  if (plan.kind === 'halt') {
    return buildHaltRenewalResult({
      detection,
      headerSignature,
      fileSha256,
      totalDataRows: extracted.rows.length,
    });
  }

  const indices = resolveColumnIndices(extracted.headers, plan.mapping);
  const parsed = parseAllRenewalRows(extracted.rows, extracted.headers, indices);
  return {
    carrier: 'gnp',
    reportKind: 'renewals',
    detectionMode: 'exact',
    proposedMapping: plan.mapping,
    headerSignature,
    fileSha256,
    receipts: [],
    renewals: parsed.renewals,
    rowErrors: parsed.rowErrors,
    guardrails: collectRenewalGuardrails({
      usedFallback: plan.usedFallback,
      totalDataRows: extracted.rows.length,
      hasScientificNotation: parsed.hasScientificNotation,
      errorCount: parsed.rowErrors.length,
    }),
    stats: {
      totalDataRows: extracted.rows.length,
      parsedRows: parsed.renewals.length,
      skippedRows: parsed.skippedRows,
      errorCount: parsed.rowErrors.length,
      duplicateFolioCount: 0,
    },
  };
}
