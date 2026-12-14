// Assembles a ReportParseOutput from what one Quálitas parser produced.
import type { ReportParseOutput } from '../../../spec.ts';
import type {
  CanonicalIssuedPolicyObservation,
  CanonicalPolicyCancellationObservation,
  CanonicalReceiptObservation,
  CanonicalRenewalObservation,
  GuardrailCode,
  RowError,
} from '../../../types.ts';

export interface OutputParts {
  readonly receipts?: readonly CanonicalReceiptObservation[];
  readonly renewals?: readonly CanonicalRenewalObservation[];
  readonly policyCancellations?: readonly CanonicalPolicyCancellationObservation[];
  readonly issuedPolicies?: readonly CanonicalIssuedPolicyObservation[];
  readonly rowErrors: readonly RowError[];
  readonly skippedRows: number;
  readonly duplicateFolioCount?: number;
}

export function buildOutput(parts: OutputParts): ReportParseOutput {
  const duplicateFolioCount = parts.duplicateFolioCount ?? 0;
  const guardrails: GuardrailCode[] = [];
  if (parts.rowErrors.some((e) => e.code === 'scientific_notation_corrupted')) {
    guardrails.push('scientific_notation_corrupted');
  }
  if (duplicateFolioCount > 0) guardrails.push('duplicate_folio_in_file');
  if (parts.rowErrors.length > 0) guardrails.push('partial_row_errors');
  return {
    receipts: parts.receipts ?? [],
    renewals: parts.renewals ?? [],
    policyCancellations: parts.policyCancellations ?? [],
    issuedPolicies: parts.issuedPolicies ?? [],
    rowErrors: parts.rowErrors,
    guardrails,
    skippedRows: parts.skippedRows,
    duplicateFolioCount,
  };
}

/** Runs `build` over every row, collecting the rows that were valid and the errors of the rest. */
export function collectRows<R, T>(
  rows: readonly R[],
  build: (row: R, errors: RowError[]) => T | null,
): { readonly items: T[]; readonly rowErrors: RowError[]; readonly skippedRows: number } {
  const items: T[] = [];
  const rowErrors: RowError[] = [];
  let skippedRows = 0;
  for (const row of rows) {
    const errors: RowError[] = [];
    const item = build(row, errors);
    if (item === null || errors.length > 0) {
      rowErrors.push(...errors);
      skippedRows += 1;
    } else {
      items.push(item);
    }
  }
  return { items, rowErrors, skippedRows };
}
