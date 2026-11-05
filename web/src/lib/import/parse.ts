// Reads an uploaded spreadsheet into plain text rows (one string per cell).
import ExcelJS from "exceljs";
import Papa from "papaparse";

export type Sheet = { name: string; rows: string[][] };

function cellToString(v: ExcelJS.CellValue): string {
  if (v === null || v === undefined) return "";
  if (v instanceof Date) {
    // exceljs gives dates as UTC midnight
    return v.toISOString().slice(0, 10);
  }
  if (typeof v === "number") {
    // Avoid 5.5512345678E+9 style output for phone numbers
    return Number.isInteger(v) ? v.toFixed(0) : String(v);
  }
  if (typeof v === "boolean") return v ? "Sí" : "No";
  if (typeof v === "string") return v;
  if (typeof v === "object") {
    if ("richText" in v && Array.isArray(v.richText)) return v.richText.map((t) => t.text).join("");
    if ("result" in v) return cellToString(v.result as ExcelJS.CellValue);
    if ("text" in v) return String((v as { text: unknown }).text ?? "");
    if ("error" in v) return "";
  }
  return String(v);
}

function trimSheet(rows: string[][]): string[][] {
  const out = rows.map((r) => r.map((c) => String(c ?? "").replace(/\s+/g, " ").trim()));
  const width = Math.max(0, ...out.map((r) => r.length));
  for (const r of out) while (r.length < width) r.push("");
  // drop trailing empty rows
  while (out.length && out[out.length - 1].every((c) => !c)) out.pop();
  return out;
}

async function readXlsx(buf: Buffer): Promise<Sheet[]> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf as unknown as ArrayBuffer);
  const sheets: Sheet[] = [];
  wb.eachSheet((ws) => {
    if (ws.state && ws.state !== "visible") return; // skip hidden sheets
    const rows: string[][] = [];
    const maxCol = ws.actualColumnCount || ws.columnCount;
    ws.eachRow({ includeEmpty: true }, (row, n) => {
      const r: string[] = [];
      for (let c = 1; c <= maxCol; c++) r.push(cellToString(row.getCell(c).value));
      rows[n - 1] = r;
    });
    for (let i = 0; i < rows.length; i++) if (!rows[i]) rows[i] = [];
    const t = trimSheet(rows);
    if (t.length) sheets.push({ name: ws.name, rows: t });
  });
  return sheets;
}

function decodeText(buf: Buffer): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buf).replace(/^﻿/, "");
  } catch {
    // Excel on Windows saves CSV as Windows-1252
    return new TextDecoder("windows-1252").decode(buf);
  }
}

function readCsv(buf: Buffer, name: string): Sheet[] {
  const text = decodeText(buf);
  const res = Papa.parse<string[]>(text, { skipEmptyLines: false });
  return [{ name: name.replace(/\.(csv|txt)$/i, ""), rows: trimSheet(res.data) }];
}

export class UnsupportedFileError extends Error {}

export async function readSpreadsheet(buf: Buffer, filename: string): Promise<Sheet[]> {
  const lower = filename.toLowerCase();
  const isZip = buf[0] === 0x50 && buf[1] === 0x4b; // xlsx files are zip archives
  const isOldXls = buf[0] === 0xd0 && buf[1] === 0xcf; // legacy .xls (BIFF)
  if (isOldXls || lower.endsWith(".xls")) {
    throw new UnsupportedFileError(
      'Este archivo es de Excel antiguo (.xls). Ábrelo en Excel y usa "Guardar como" Libro de Excel (.xlsx), luego súbelo de nuevo.',
    );
  }
  if (isZip || lower.endsWith(".xlsx") || lower.endsWith(".xlsm")) return readXlsx(buf);
  if (lower.endsWith(".csv") || lower.endsWith(".txt")) return readCsv(buf, filename);
  throw new UnsupportedFileError("Formato no soportado. Sube un archivo .xlsx o .csv.");
}
