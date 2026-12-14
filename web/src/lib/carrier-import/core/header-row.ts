// Finds the header row in a 2D grid of cell text: skips preamble rows above it and
// stops reading data at a blank or totals row when asked to. Carrier-agnostic.
import type { Table, TableRow } from './table.ts';

export interface LocateTableOptions {
  /** True for the header row. Default: the first non-blank row. Use it to skip preamble text. */
  readonly isHeader?: (cells: readonly string[]) => boolean;
  /** True for a footer/totals row; reading stops before it. */
  readonly isEndRow?: (cells: readonly string[]) => boolean;
  /** Stop at the first blank row after the header (default: blank rows are skipped). */
  readonly stopAtBlank?: boolean;
  /** Fail with `too_many_rows` when more data rows than this are read. */
  readonly maxRows?: number;
}

export type LocateTableResult =
  | { readonly ok: true; readonly table: Table; readonly preambleRows: number }
  | { readonly ok: false; readonly code: 'header_not_found' | 'too_many_rows' };

function isBlank(cells: readonly string[]): boolean {
  return cells.every((cell) => cell.trim() === '');
}

function collectRows(
  grid: readonly (readonly string[])[],
  from: number,
  options: LocateTableOptions,
): { readonly rows: TableRow[] } | { readonly tooMany: true } {
  const rows: TableRow[] = [];
  for (let i = from; i < grid.length; i += 1) {
    const cells = grid[i] ?? [];
    if (isBlank(cells)) {
      if (options.stopAtBlank === true) break;
      continue;
    }
    if (options.isEndRow?.(cells) === true) break;
    if (options.maxRows !== undefined && rows.length >= options.maxRows) return { tooMany: true };
    rows.push({ rowNumber: i + 1, values: cells });
  }
  return { rows };
}

/**
 * Locates the header row of `grid` (row i is file row i + 1) and returns it with the data rows
 * below it. Headers are trimmed; data cells are kept verbatim.
 */
export function locateTable(
  grid: readonly (readonly string[])[],
  options: LocateTableOptions = {},
): LocateTableResult {
  const isHeader = options.isHeader ?? (() => true);
  const headerIndex = grid.findIndex((cells) => !isBlank(cells) && isHeader(cells));
  const headerCells = grid[headerIndex];
  if (headerCells === undefined) return { ok: false, code: 'header_not_found' };

  const collected = collectRows(grid, headerIndex + 1, options);
  if ('tooMany' in collected) return { ok: false, code: 'too_many_rows' };
  return {
    ok: true,
    table: { headers: headerCells.map((h) => h.trim()), rows: collected.rows },
    preambleRows: grid.slice(0, headerIndex).filter((cells) => !isBlank(cells)).length,
  };
}
