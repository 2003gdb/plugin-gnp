// Reads a legacy `.xls` (BIFF8) sheet into a carrier-agnostic table. Server-only.
// These exports have a preamble, a header block of 1-3 lines over merged cells, and footer rows,
// so the header is built per column and the data rows are returned at their raw column positions.
import { read, utils } from 'xlsx';
import { locateTable } from './header-row.ts';
import { MAX_XLSX_BYTES, MAX_XLSX_ROWS } from './read-xlsx.ts';
import { repairLostLetters } from './repair-text.ts';
import { EMPTY_TABLE, type Table } from './table.ts';

export type XlsErrorCode = 'file_too_large' | 'xls_unreadable' | 'too_many_rows';

export type ReadXlsResult =
  { readonly ok: true; readonly table: Table; readonly grid: readonly (readonly string[])[] } | { readonly ok: false; readonly code: XlsErrorCode };

export interface ReadXlsOptions {
  /** True for the first line of the header block (skips the preamble above it). */
  readonly isHeaderStart: (cells: readonly string[]) => boolean;
  /** True for a footer row; reading stops before it. */
  readonly isEndRow: (cells: readonly string[]) => boolean;
}

function isBlank(cells: readonly string[]): boolean {
  return cells.every((cell) => cell.trim() === '');
}

/**
 * Text of one cell. With `raw: false` SheetJS already returns each cell's formatted text (`w`),
 * so leading zeros survive; any other value falls back to its primitive text.
 */
function cellText(cell: unknown): string {
  if (typeof cell === 'string') return repairLostLetters(cell);
  return typeof cell === 'number' || typeof cell === 'boolean' ? String(cell) : '';
}

/** Text grid of the first sheet that has any content (later sheets are never read). */
function firstSheetGrid(input: Uint8Array): string[][] | null {
  const workbook = read(input, {
    type: 'array',
    cellFormula: false,
    cellHTML: false,
    cellStyles: false,
    sheetStubs: false,
    sheetRows: MAX_XLSX_ROWS + 200,
  });
  for (const name of workbook.SheetNames) {
    const sheet = workbook.Sheets[name];
    if (sheet === undefined) continue;
    const raw = utils.sheet_to_json<unknown[]>(sheet, { header: 1, raw: false, defval: '' });
    const grid = raw.map((row) => row.map(cellText));
    if (grid.some((row) => !isBlank(row))) return grid;
  }
  return null;
}

/** One header per column that has header text, with the block's lines joined by a space. */
function joinHeaderBlock(block: readonly (readonly string[])[]): string[] {
  const width = Math.max(...block.map((row) => row.length));
  const joined: string[] = [];
  for (let col = 0; col < width; col += 1) {
    joined.push(
      block
        .map((row) => (row[col] ?? '').trim())
        .filter((text) => text !== '')
        .join(' '),
    );
  }
  return joined;
}

/**
 * Returns `headers` compacted to the columns that have header text (in file order) and `rows`
 * at their raw column positions; a report maps its data columns itself.
 */
export function readXlsTable(input: Uint8Array, options: ReadXlsOptions): ReadXlsResult {
  if (input.byteLength > MAX_XLSX_BYTES) return { ok: false, code: 'file_too_large' };
  let grid: string[][] | null;
  try {
    grid = firstSheetGrid(input);
  } catch {
    return { ok: false, code: 'xls_unreadable' };
  }
  if (grid === null) return { ok: true, table: EMPTY_TABLE, grid: [] };

  const start = grid.findIndex((cells) => !isBlank(cells) && options.isHeaderStart(cells));
  if (start === -1) return { ok: true, table: EMPTY_TABLE, grid };
  let end = start;
  while (end < grid.length && !isBlank(grid[end] ?? [])) end += 1;

  // Same row numbers as the file: preamble and earlier header lines become blank rows.
  const headerRow = joinHeaderBlock(grid.slice(start, end));
  const shaped = grid.map((row, i) => (i < end - 1 ? [] : i === end - 1 ? headerRow : row));
  const located = locateTable(shaped, { maxRows: MAX_XLSX_ROWS, isEndRow: options.isEndRow });
  if (!located.ok) {
    return located.code === 'too_many_rows'
      ? { ok: false, code: 'too_many_rows' }
      : { ok: true, table: EMPTY_TABLE, grid };
  }
  const headers = located.table.headers.filter((header) => header !== '');
  return { ok: true, table: { headers, rows: located.table.rows }, grid };
}
