// Reads the first worksheet of an `.xlsx` workbook into a carrier-agnostic table.
// Tolerates minimal Apache POI workbooks without default styles (never touches `cell.text`).
import ExcelJS from 'exceljs';
import type { Worksheet } from 'exceljs';
import { locateTable, type LocateTableOptions } from './header-row.ts';
import { repairLostLetters } from './repair-text.ts';
import { EMPTY_TABLE, type Table } from './table.ts';

export const MAX_XLSX_BYTES = 15 * 1024 * 1024;
export const MAX_XLSX_ROWS = 50_000;

export type XlsxErrorCode = 'file_too_large' | 'invalid_xlsx' | 'too_many_rows';

export type ReadXlsxResult =
  | { readonly ok: true; readonly table: Table; readonly createdAt: Date | null }
  | { readonly ok: false; readonly code: XlsxErrorCode };

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function extractObjectCellText(obj: Record<string, unknown>): string {
  const richText = obj['richText'];
  if (Array.isArray(richText)) {
    return repairLostLetters(
      richText
        .map((part: unknown) =>
          isRecord(part) && typeof part['text'] === 'string' ? part['text'] : '',
        )
        .join(''),
    );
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
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === 'string') return repairLostLetters(value);
  if (typeof value === 'number') return formatNumberCell(value);
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  return isRecord(value) ? extractObjectCellText(value) : '';
}

function worksheetToGrid(worksheet: Worksheet): string[][] {
  const grid: string[][] = [];
  for (let rowNumber = 1; rowNumber <= worksheet.rowCount; rowNumber += 1) {
    const row = worksheet.getRow(rowNumber);
    const values: string[] = [];
    for (let col = 1; col <= worksheet.columnCount; col += 1) {
      values.push(extractCellText(row.getCell(col).value));
    }
    grid.push(values);
  }
  return grid;
}

/** Loads the first worksheet and locates its header row; an empty workbook yields an empty table. */
export async function readXlsxTable(
  input: Uint8Array,
  options: LocateTableOptions = {},
): Promise<ReadXlsxResult> {
  if (input.byteLength > MAX_XLSX_BYTES) return { ok: false, code: 'file_too_large' };
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(toArrayBuffer(input));
  } catch {
    return { ok: false, code: 'invalid_xlsx' };
  }
  const createdAt =
    workbook.created instanceof Date && Number.isFinite(workbook.created.getTime())
      ? workbook.created
      : null;
  const worksheet = workbook.worksheets[0];
  if (worksheet === undefined) return { ok: true, table: EMPTY_TABLE, createdAt };

  const located = locateTable(worksheetToGrid(worksheet), { maxRows: MAX_XLSX_ROWS, ...options });
  if (located.ok) return { ok: true, table: located.table, createdAt };
  if (located.code === 'too_many_rows') return { ok: false, code: 'too_many_rows' };
  return { ok: true, table: EMPTY_TABLE, createdAt };
}
