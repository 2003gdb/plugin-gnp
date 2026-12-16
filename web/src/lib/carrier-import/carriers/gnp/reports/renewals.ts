// GNP Renovaciones Autos › Lista_previos_renovacion (.xlsx).
import type { TableRow } from '../../../core/table.ts';
import type { ReportParseInput, ReportParseOutput, ReportSpec } from '../../../spec.ts';
import type { CanonicalRenewalObservation, GuardrailCode, RowError } from '../../../types.ts';
import { mexicoToday } from '../../../../crm/carrier-calendar.ts';
import { RENEWAL_FIELDS } from './renewal-fields.ts';
import { parseRenewalRow } from './renewal-row.ts';

function parseAllRenewalRows(
  rows: readonly TableRow[],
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

function parseGnpRenewals(input: ReportParseInput): ReportParseOutput {
  const parsed = parseAllRenewalRows(input.rows, input.headers, input.indices);
  const guardrails: GuardrailCode[] = [];
  if (parsed.hasScientificNotation) guardrails.push('scientific_notation_corrupted');
  if (parsed.rowErrors.length > 0) guardrails.push('partial_row_errors');
  return {
    receipts: [],
    renewals: parsed.renewals,
    policyCancellations: [],
    issuedPolicies: [],
    rowErrors: parsed.rowErrors,
    guardrails,
    skippedRows: parsed.skippedRows,
    duplicateFolioCount: 0,
  };
}

export const gnpRenewalsReport: ReportSpec = {
  kind: 'renewals',
  sourceReport: 'gnp_renovaciones',
  title: 'Lista de previos de renovación',
  screen: 'Renovaciones › Lista_previos_renovacion',
  recommended: true,
  files: ['xlsx'],
  // GNP stamps the original workbook's creation time when generating the export.
  readExportAsOf: ({ workbookCreatedAt }) =>
    workbookCreatedAt === null ? null : mexicoToday(workbookCreatedAt),
  fields: RENEWAL_FIELDS,
  parse: parseGnpRenewals,
};
