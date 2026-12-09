// Parser for GNP Cobranza CSV exports: Pólizas pendientes, Pólizas pagadas, Pólizas canceladas.
import { parseCsv, type ParsedCsvRow } from '../csv.ts';
import { computeHeaderSignature, detectCarrierReport, type DetectionResult } from '../detector.ts';
import { sha256Hex } from '../hash.ts';
import type {
  CanonicalReceiptObservation,
  CanonicalReceiptStatus,
  GuardrailCode,
  HeaderMappingProposal,
  ParseFileOptions,
  ParsedCarrierFileResult,
  ParseStats,
  ReceiptReportKind,
  RowError,
} from '../types.ts';
import {
  calendarDaysBetween,
  nameTokenSetKey,
  normalizeChannel,
  normalizeHeaderKey,
  normalizeLine,
  normalizeNameKey,
  normalizeStatusText,
  parseCalendarDate,
  parseGnpFolio,
  parseGnpPolicyNumber,
  parseMoneyCentavos,
} from '../values.ts';

const SAMPLE_ROW_LIMIT = 25;

function emptyStats(totalDataRows = 0): ParseStats {
  return {
    totalDataRows,
    parsedRows: 0,
    skippedRows: 0,
    errorCount: 0,
    duplicateFolioCount: 0,
  };
}

function isReceiptReportKind(kind: string | null | undefined): kind is ReceiptReportKind {
  return kind === 'pending_receipts' || kind === 'paid_receipts' || kind === 'cancelled_receipts';
}

function canonicalStatusForReport(reportKind: ReceiptReportKind): CanonicalReceiptStatus {
  switch (reportKind) {
    case 'pending_receipts':
      return 'pending';
    case 'paid_receipts':
      return 'paid';
    case 'cancelled_receipts':
      return 'cancelled';
  }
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

function cellValue(row: ParsedCsvRow, indices: ReadonlyMap<string, number>, field: string): string {
  const idx = indices.get(field);
  if (idx === undefined) return '';
  return row.values[idx] ?? '';
}

interface RowParseOutcome {
  readonly observation: CanonicalReceiptObservation | null;
  readonly errors: readonly RowError[];
  readonly hasScientificNotation: boolean;
}

interface ParseRowContext {
  readonly reportKind: ReceiptReportKind;
  readonly headers: readonly string[];
  readonly indices: ReadonlyMap<string, number>;
}

function parseOptionalEventDates(
  row: ParsedCsvRow,
  ctx: ParseRowContext,
  errors: RowError[],
): { readonly paymentDate: string | null; readonly cancellationDate: string | null } {
  if (ctx.reportKind === 'paid_receipts') {
    const paid = parseCalendarDate(cellValue(row, ctx.indices, 'paymentDate'));
    if (!paid.ok) {
      errors.push({ row: row.rowNumber, column: 'paymentDate', code: paid.code });
      return { paymentDate: null, cancellationDate: null };
    }
    return { paymentDate: paid.value, cancellationDate: null };
  }
  if (ctx.reportKind === 'cancelled_receipts') {
    const cancelled = parseCalendarDate(cellValue(row, ctx.indices, 'cancellationDate'));
    if (!cancelled.ok) {
      errors.push({ row: row.rowNumber, column: 'cancellationDate', code: cancelled.code });
      return { paymentDate: null, cancellationDate: null };
    }
    return { paymentDate: null, cancellationDate: cancelled.value };
  }
  return { paymentDate: null, cancellationDate: null };
}

interface ValidatedReceiptCore {
  readonly policyNumber: string;
  readonly folio: string;
  readonly clientName: string;
  readonly amountCentavos: number;
  readonly currency: string;
  readonly periodStart: string;
  readonly periodEnd: string;
  readonly paymentDate: string | null;
  readonly cancellationDate: string | null;
}

interface CoreValidationResult {
  readonly core: ValidatedReceiptCore | null;
  readonly errors: readonly RowError[];
  readonly hasScientificNotation: boolean;
}

function validatePolicyAndFolio(
  row: ParsedCsvRow,
  indices: ReadonlyMap<string, number>,
  errors: RowError[],
): {
  readonly policyNumber: string | null;
  readonly folio: string | null;
  readonly hasScientificNotation: boolean;
} {
  let hasScientificNotation = false;
  const policy = parseGnpPolicyNumber(cellValue(row, indices, 'policyNumber'));
  if (!policy.ok) {
    errors.push({ row: row.rowNumber, column: 'policyNumber', code: policy.code });
    if (policy.code === 'scientific_notation_corrupted') hasScientificNotation = true;
  }
  const folio = parseGnpFolio(cellValue(row, indices, 'folio'));
  if (!folio.ok) {
    errors.push({ row: row.rowNumber, column: 'folio', code: folio.code });
    if (folio.code === 'scientific_notation_corrupted') hasScientificNotation = true;
  }
  return {
    policyNumber: policy.ok ? policy.value : null,
    folio: folio.ok ? folio.value : null,
    hasScientificNotation,
  };
}

function validateDatesAndMoney(
  row: ParsedCsvRow,
  ctx: ParseRowContext,
  errors: RowError[],
): {
  readonly amountCentavos: number | null;
  readonly currency: string;
  readonly periodStart: string | null;
  readonly periodEnd: string | null;
  readonly paymentDate: string | null;
  readonly cancellationDate: string | null;
} {
  const amount = parseMoneyCentavos(cellValue(row, ctx.indices, 'amount'));
  if (!amount.ok) errors.push({ row: row.rowNumber, column: 'amount', code: amount.code });

  const periodStart = parseCalendarDate(cellValue(row, ctx.indices, 'periodStart'));
  if (!periodStart.ok) {
    errors.push({ row: row.rowNumber, column: 'periodStart', code: periodStart.code });
  }

  const periodEnd = parseCalendarDate(cellValue(row, ctx.indices, 'periodEnd'));
  if (!periodEnd.ok) {
    errors.push({ row: row.rowNumber, column: 'periodEnd', code: periodEnd.code });
  }

  const eventDates = parseOptionalEventDates(row, ctx, errors);
  return {
    amountCentavos: amount.ok ? amount.value.centavos : null,
    currency: amount.ok ? amount.value.currency : 'MXN',
    periodStart: periodStart.ok ? periodStart.value : null,
    periodEnd: periodEnd.ok ? periodEnd.value : null,
    paymentDate: eventDates.paymentDate,
    cancellationDate: eventDates.cancellationDate,
  };
}

function validateReceiptCore(row: ParsedCsvRow, ctx: ParseRowContext): CoreValidationResult {
  const errors: RowError[] = [];
  const ids = validatePolicyAndFolio(row, ctx.indices, errors);
  const clientName = cellValue(row, ctx.indices, 'clientName').trim();
  if (clientName === '') errors.push({ row: row.rowNumber, column: 'clientName', code: 'empty' });
  const finance = validateDatesAndMoney(row, ctx, errors);

  if (
    errors.length > 0 ||
    ids.policyNumber === null ||
    ids.folio === null ||
    finance.amountCentavos === null ||
    finance.periodStart === null ||
    finance.periodEnd === null
  ) {
    return { core: null, errors, hasScientificNotation: ids.hasScientificNotation };
  }

  return {
    core: {
      policyNumber: ids.policyNumber,
      folio: ids.folio,
      clientName,
      amountCentavos: finance.amountCentavos,
      currency: finance.currency,
      periodStart: finance.periodStart,
      periodEnd: finance.periodEnd,
      paymentDate: finance.paymentDate,
      cancellationDate: finance.cancellationDate,
    },
    errors: [],
    hasScientificNotation: false,
  };
}

function parseReceiptRow(row: ParsedCsvRow, ctx: ParseRowContext): RowParseOutcome {
  const validated = validateReceiptCore(row, ctx);
  if (validated.core === null) {
    return {
      observation: null,
      errors: validated.errors,
      hasScientificNotation: validated.hasScientificNotation,
    };
  }
  const { core } = validated;
  const rawLine = cellValue(row, ctx.indices, 'lineOfBusiness').trim();
  const rawChannel = cellValue(row, ctx.indices, 'channel').trim();
  const rawStatusText = normalizeStatusText(cellValue(row, ctx.indices, 'rawStatus'));
  const rawReceiptType = normalizeStatusText(cellValue(row, ctx.indices, 'receiptType'));
  const receiptType = rawReceiptType !== '' ? rawReceiptType : null;
  const durationDays = calendarDaysBetween(core.periodStart, core.periodEnd);
  const isAdditionalContribution =
    (receiptType !== null && normalizeHeaderKey(receiptType) === 'APORTACION ADICIONAL') ||
    (durationDays >= 0 && durationDays <= 1);

  return {
    observation: {
      carrier: 'gnp',
      reportKind: ctx.reportKind,
      policyNumber: core.policyNumber,
      lineOfBusiness: normalizeLine(rawLine),
      rawLineOfBusiness: rawLine,
      clientName: core.clientName,
      clientNameKey: normalizeNameKey(core.clientName),
      clientNameTokens: nameTokenSetKey(core.clientName),
      folio: core.folio,
      status: canonicalStatusForReport(ctx.reportKind),
      rawCarrierStatus:
        ctx.reportKind === 'pending_receipts' && rawStatusText !== '' ? rawStatusText : null,
      amountCentavos: core.amountCentavos,
      currency: core.currency,
      periodStart: core.periodStart,
      periodEnd: core.periodEnd,
      paymentDate: core.paymentDate,
      cancellationDate: core.cancellationDate,
      channel: normalizeChannel(rawChannel),
      rawChannel,
      receiptType,
      isAdditionalContribution,
      sourceRowNumber: row.rowNumber,
      rawRow: buildRawRow(ctx.headers, row.values),
    },
    errors: [],
    hasScientificNotation: false,
  };
}

function isFilteredPendingSubset(receipts: readonly CanonicalReceiptObservation[]): boolean {
  if (receipts.length === 0) return false;

  const allAgentExigible = receipts.every((r) => {
    const statusKey = normalizeHeaderKey(r.rawCarrierStatus ?? '');
    return r.channel === 'agent_collection' && statusKey.includes('PENDIENTE EXIGIBLE');
  });

  const allBankDefinitiveReject = receipts.every((r) => {
    const statusKey = normalizeHeaderKey(r.rawCarrierStatus ?? '');
    return (
      r.channel === 'bank_debit' &&
      statusKey.includes('RECHAZO DEFINITIVO') &&
      !statusKey.includes('PENDIENTE')
    );
  });

  return allAgentExigible || allBankDefinitiveReject;
}

function resolveParsePlan(
  detection: DetectionResult,
  options: ParseFileOptions | undefined,
):
  | {
      readonly kind: 'ready';
      readonly reportKind: ReceiptReportKind;
      readonly mapping: HeaderMappingProposal;
      readonly usedFallback: boolean;
    }
  | { readonly kind: 'halt' } {
  if (options?.confirmedMapping !== undefined && isReceiptReportKind(options.confirmedReportKind)) {
    return {
      kind: 'ready',
      reportKind: options.confirmedReportKind,
      mapping: buildMappingFromConfirmed(options.confirmedMapping),
      usedFallback: detection.detectionMode !== 'exact',
    };
  }
  if (detection.detectionMode === 'exact' && isReceiptReportKind(detection.reportKind)) {
    return {
      kind: 'ready',
      reportKind: detection.reportKind,
      mapping: detection.proposedMapping,
      usedFallback: false,
    };
  }
  return { kind: 'halt' };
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

function parseAllReceiptRows(
  rows: readonly ParsedCsvRow[],
  ctx: ParseRowContext,
): {
  readonly receipts: readonly CanonicalReceiptObservation[];
  readonly rowErrors: readonly RowError[];
  readonly hasScientificNotation: boolean;
  readonly duplicateFolioCount: number;
  readonly skippedRows: number;
} {
  const receipts: CanonicalReceiptObservation[] = [];
  const rowErrors: RowError[] = [];
  const seenFolios = new Set<string>();
  let hasScientificNotation = false;
  let duplicateFolioCount = 0;
  let skippedRows = 0;

  for (const row of rows) {
    const outcome = parseReceiptRow(row, ctx);
    if (outcome.hasScientificNotation) hasScientificNotation = true;
    if (outcome.observation === null) {
      rowErrors.push(...outcome.errors);
      skippedRows += 1;
      continue;
    }
    if (seenFolios.has(outcome.observation.folio)) {
      duplicateFolioCount += 1;
      skippedRows += 1;
      rowErrors.push({ row: row.rowNumber, column: 'folio', code: 'duplicate_folio' });
      continue;
    }
    seenFolios.add(outcome.observation.folio);
    receipts.push(outcome.observation);
  }

  return { receipts, rowErrors, hasScientificNotation, duplicateFolioCount, skippedRows };
}

function buildHaltResult(params: {
  readonly detection: DetectionResult;
  readonly headerSignature: string;
  readonly fileSha256: string;
  readonly baseGuardrails: readonly GuardrailCode[];
  readonly totalDataRows: number;
}): ParsedCarrierFileResult {
  const guardrails: GuardrailCode[] = [...params.baseGuardrails];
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

function collectPostParseGuardrails(params: {
  readonly base: readonly GuardrailCode[];
  readonly usedFallback: boolean;
  readonly totalDataRows: number;
  readonly reportKind: ReceiptReportKind;
  readonly parsed: ReturnType<typeof parseAllReceiptRows>;
}): readonly GuardrailCode[] {
  const guardrails: GuardrailCode[] = [...params.base];
  if (params.usedFallback) guardrails.push('header_fallback_used');
  if (params.totalDataRows === 0) guardrails.push('empty_report');
  if (params.parsed.hasScientificNotation) guardrails.push('scientific_notation_corrupted');
  if (params.parsed.duplicateFolioCount > 0) guardrails.push('duplicate_folio_in_file');
  if (params.parsed.rowErrors.length > 0) guardrails.push('partial_row_errors');
  if (params.reportKind === 'pending_receipts' && isFilteredPendingSubset(params.parsed.receipts)) {
    guardrails.push('filtered_subset_suspected');
  }
  return guardrails;
}

/**
 * Parses a GNP Cobranza CSV export (`Pólizas pendientes`, `Pólizas pagadas`, or `Pólizas canceladas`).
 * Isolates row-level errors without leaking PII and enforces filtered-subset and fallback guardrails.
 */
export function parseGnpCobranzaCsv(
  input: Uint8Array | string,
  options?: ParseFileOptions,
): ParsedCarrierFileResult {
  const fileSha256 = sha256Hex(input);
  const csv = parseCsv(input);
  if (!csv.ok) return buildFileErrorResult(fileSha256, csv.code);

  const baseGuardrails: GuardrailCode[] = csv.websealPreambleStripped
    ? ['webseal_preamble_stripped']
    : [];
  const headerSignature = computeHeaderSignature(csv.headers);
  const detection = detectCarrierReport({
    headers: csv.headers,
    sampleRows: csv.rows.slice(0, SAMPLE_ROW_LIMIT).map((r) => r.values),
    fileKind: 'csv',
    ...(options?.carrierHint !== undefined ? { carrierHint: options.carrierHint } : {}),
  });

  const plan = resolveParsePlan(detection, options);
  if (plan.kind === 'halt') {
    return buildHaltResult({
      detection,
      headerSignature,
      fileSha256,
      baseGuardrails,
      totalDataRows: csv.rows.length,
    });
  }

  const indices = resolveColumnIndices(csv.headers, plan.mapping);
  const parsed = parseAllReceiptRows(csv.rows, {
    reportKind: plan.reportKind,
    headers: csv.headers,
    indices,
  });

  const guardrails = collectPostParseGuardrails({
    base: baseGuardrails,
    usedFallback: plan.usedFallback,
    totalDataRows: csv.rows.length,
    reportKind: plan.reportKind,
    parsed,
  });

  return {
    carrier: 'gnp',
    reportKind: plan.reportKind,
    detectionMode: 'exact',
    proposedMapping: plan.mapping,
    headerSignature,
    fileSha256,
    receipts: parsed.receipts,
    renewals: [],
    rowErrors: parsed.rowErrors,
    guardrails,
    stats: {
      totalDataRows: csv.rows.length,
      parsedRows: parsed.receipts.length,
      skippedRows: parsed.skippedRows,
      errorCount: parsed.rowErrors.length,
      duplicateFolioCount: parsed.duplicateFolioCount,
    },
  };
}
