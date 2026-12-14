// Bridges the registry's `.xls` reports to the sheet reader and the row projection.
import type { ReadXlsOptions } from './core/read-xls.ts';
import type { TableRow } from './core/table.ts';
import { normalizeHeaderKey } from './core/values.ts';
import type { CarrierSpec, ReportSpec } from './spec.ts';

function firstCell(cells: readonly string[]): string {
  return normalizeHeaderKey(cells.find((cell) => cell.trim() !== '') ?? '');
}

/** Header-start and footer predicates built from every `.xls` report in the registry. */
export function xlsReadOptions(carriers: readonly CarrierSpec[]): ReadXlsOptions {
  const sheets = carriers.flatMap((c) => c.reports.map((r) => r.sheet)).filter((s) => s !== undefined);
  const endMarkers = sheets.flatMap((s) => s.endMarkers);
  return {
    isHeaderStart: (cells) => sheets.some((s) => s.headerStart === firstCell(cells)),
    isEndRow: (cells) =>
      cells.some((cell) => {
        const key = normalizeHeaderKey(cell);
        return endMarkers.some((marker) => key.startsWith(marker));
      }),
  };
}

/** Rows reduced to the report's data columns (same order as its fields); raw when it has none. */
export function projectRows(report: ReportSpec, rows: readonly TableRow[]): readonly TableRow[] {
  const columns = report.sheet?.dataColumns;
  if (columns === undefined) return rows;
  return rows.map((row) => ({
    rowNumber: row.rowNumber,
    values: columns.map((col) => row.values[col] ?? ''),
  }));
}
