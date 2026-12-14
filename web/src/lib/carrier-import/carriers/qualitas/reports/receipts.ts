// Shared by `Pólizas por cobrar` (pending) and `Pólizas pagadas` (paid): one receipt per row.
import { buildRawRow, type TableRow } from '../../../core/table.ts';
import { nameTokenSetKey, normalizeLine, normalizeNameKey } from '../../../core/values.ts';
import type { ReportParseInput, ReportParseOutput } from '../../../spec.ts';
import type { CanonicalReceiptObservation, ReceiptReportKind, RowError } from '../../../types.ts';
import { parseQualitasEndorsement, parseQualitasFolio, parseQualitasPolicy } from '../ids.ts';
import { mexicoToday, paymentFrequency, pendingStatusText } from '../status.ts';
import { buildOutput } from './output.ts';
import { date, ident, money, requiredText, text, type RowCtx } from './row-read.ts';

type QualitasReceiptKind = Extract<ReceiptReportKind, 'pending_receipts' | 'paid_receipts'>;

function extraOf(entries: Readonly<Record<string, string | null>>): Record<string, string> {
  const extra: Record<string, string> = {};
  for (const [key, value] of Object.entries(entries)) {
    if (value !== null && value !== '') extra[key] = value;
  }
  return extra;
}

interface ReceiptScope {
  readonly kind: QualitasReceiptKind;
  readonly input: ReportParseInput;
  /** Day the overdue wording is computed against (the file's own as-of date). */
  readonly asOf: string;
}

function buildReceipt(ctx: RowCtx, scope: ReceiptScope): CanonicalReceiptObservation | null {
  const { kind, input, asOf } = scope;
  const pending = kind === 'pending_receipts';
  const policyNumber = ident(ctx, 'policyNumber', parseQualitasPolicy);
  const folio = ident(ctx, 'folio', parseQualitasFolio);
  const endorsement = ident(ctx, 'endorsement', parseQualitasEndorsement);
  const clientName = requiredText(ctx, 'clientName');
  const amount = money(ctx, pending ? 'amount' : 'totalPremium');
  const due = pending ? date(ctx, 'dueDate') : null;
  const graceEnd = pending ? date(ctx, 'graceEnd') : null;
  const paidOn = pending ? null : date(ctx, 'paymentDate');
  const when = due ?? paidOn;
  if (policyNumber === null || folio === null || clientName === null) return null;
  if (amount === null || when === null || endorsement === null) return null;

  const rawLine = text(ctx, 'lineOfBusiness');
  return {
    carrier: 'qualitas',
    reportKind: kind,
    policyNumber,
    lineOfBusiness: rawLine === '04' ? 'autos' : normalizeLine(rawLine),
    rawLineOfBusiness: rawLine,
    clientName,
    clientNameKey: normalizeNameKey(clientName),
    clientNameTokens: nameTokenSetKey(clientName),
    folio,
    status: pending ? 'pending' : 'paid',
    rawCarrierStatus: pending ? pendingStatusText(when, asOf) : null,
    amountCentavos: amount.centavos,
    currency: amount.currency,
    // The report has no coverage period: both are the due date (pending) or the payment day.
    periodStart: when,
    periodEnd: when,
    paymentDate: paidOn,
    cancellationDate: null,
    channel: 'unknown',
    rawChannel: '',
    receiptType: null,
    isAdditionalContribution: false,
    sourceRowNumber: ctx.row.rowNumber,
    rawRow: buildRawRow(input.headers, ctx.row.values),
    extra: extraOf({
      serie: text(ctx, 'serie'),
      endorsement,
      grace_end: graceEnd,
      client_code: text(ctx, 'clientCode'),
      payment_frequency: paymentFrequency(text(ctx, 'payment')),
    }),
  };
}

/** Rows identical in every cell are the same receipt listed twice; keep the first. */
function dropExactDuplicates(rows: readonly TableRow[]): {
  readonly rows: TableRow[];
  readonly dropped: number;
} {
  const seen = new Set<string>();
  const kept: TableRow[] = [];
  for (const row of rows) {
    const key = row.values.join('\u0000');
    if (seen.has(key)) continue;
    seen.add(key);
    kept.push(row);
  }
  return { rows: kept, dropped: rows.length - kept.length };
}

/** Parses all rows of one Quálitas receipt report. */
export function parseQualitasReceipts(
  kind: QualitasReceiptKind,
  input: ReportParseInput,
): ReportParseOutput {
  const { rows, dropped } =
    kind === 'paid_receipts'
      ? dropExactDuplicates(input.rows)
      : { rows: input.rows, dropped: 0 };
  const asOf = input.sourceAsOf ?? mexicoToday();
  const receipts: CanonicalReceiptObservation[] = [];
  const rowErrors: RowError[] = [];
  const seenFolios = new Set<string>();
  let skippedRows = dropped;
  let duplicateFolioCount = 0;

  for (const row of rows) {
    const errors: RowError[] = [];
    const receipt = buildReceipt({ row, indices: input.indices, errors }, { kind, input, asOf });
    if (receipt === null || errors.length > 0) {
      rowErrors.push(...errors);
      skippedRows += 1;
    } else if (seenFolios.has(receipt.folio)) {
      rowErrors.push({ row: row.rowNumber, column: 'folio', code: 'duplicate_folio' });
      duplicateFolioCount += 1;
      skippedRows += 1;
    } else {
      seenFolios.add(receipt.folio);
      receipts.push(receipt);
    }
  }
  return buildOutput({ receipts, rowErrors, skippedRows, duplicateFolioCount });
}
