// Parses a GNP Cobranza CSV into receipt observations (shared by pending, paid and cancelled).
// Isolates row-level errors without PII and applies the filtered-subset guardrail.
import type { ReportParseInput, ReportParseOutput } from '../../../spec.ts';
import { normalizeHeaderKey } from '../../../core/values.ts';
import type {
  CanonicalReceiptObservation,
  GuardrailCode,
  ReceiptReportKind,
  RowError,
} from '../../../types.ts';
import { parseReceiptRow, type ParseRowContext } from './receipt-row.ts';
import type { TableRow } from '../../../core/table.ts';

function parseAllReceiptRows(
  rows: readonly TableRow[],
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


/** Parses all rows of one GNP receipt report kind. */
export function parseGnpReceipts(
  reportKind: ReceiptReportKind,
  input: ReportParseInput,
): ReportParseOutput {
  const parsed = parseAllReceiptRows(input.rows, {
    reportKind,
    headers: input.headers,
    indices: input.indices,
  });

  const guardrails: GuardrailCode[] = [];
  if (parsed.hasScientificNotation) guardrails.push('scientific_notation_corrupted');
  if (parsed.duplicateFolioCount > 0) guardrails.push('duplicate_folio_in_file');
  if (parsed.rowErrors.length > 0) guardrails.push('partial_row_errors');
  if (reportKind === 'pending_receipts' && isFilteredPendingSubset(parsed.receipts)) {
    guardrails.push('filtered_subset_suspected');
  }

  return {
    receipts: parsed.receipts,
    renewals: [],
    policyCancellations: [],
    issuedPolicies: [],
    rowErrors: parsed.rowErrors,
    guardrails,
    skippedRows: parsed.skippedRows,
    duplicateFolioCount: parsed.duplicateFolioCount,
  };
}
