// Row-level validation and mapping for the GNP Cobranza receipt reports.
import {
  buildRawRow,
  cellValue,
  type TableRow,
} from '../../../core/table.ts';
import {
  calendarDaysBetween,
  nameTokenSetKey,
  normalizeChannel,
  normalizeHeaderKey,
  normalizeLine,
  normalizeNameKey,
  normalizeStatusText,
  parseCalendarDate,
  parseMoneyCentavos,
} from '../../../core/values.ts';
import type {
  CanonicalReceiptObservation,
  CanonicalReceiptStatus,
  ReceiptReportKind,
  RowError,
} from '../../../types.ts';
import { parseGnpFolio, parseGnpPolicyNumber } from '../ids.ts';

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

export interface RowParseOutcome {
  readonly observation: CanonicalReceiptObservation | null;
  readonly errors: readonly RowError[];
  readonly hasScientificNotation: boolean;
}

export interface ParseRowContext {
  readonly reportKind: ReceiptReportKind;
  readonly headers: readonly string[];
  readonly indices: ReadonlyMap<string, number>;
}

function parseOptionalEventDates(
  row: TableRow,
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
  row: TableRow,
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
  row: TableRow,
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

function validateReceiptCore(row: TableRow, ctx: ParseRowContext): CoreValidationResult {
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

export function parseReceiptRow(row: TableRow, ctx: ParseRowContext): RowParseOutcome {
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
      extra: {},
    },
    errors: [],
    hasScientificNotation: false,
  };
}

