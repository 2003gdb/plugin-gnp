// Reads one sheet of an agent's Excel into rows of labelled cells. Columns are found by their header
// text (rows 3 and 4), never by letter, so a moved or hidden column still lands in the right place.
import type { Cell, Worksheet } from 'exceljs';
import { redactCard } from './sensitive.ts';

export interface SourceCell {
  readonly col: string;
  /** Header for matching: upper case, no accents, single spaces. */
  readonly key: string;
  /** Header as written, for people. */
  readonly title: string;
  readonly value: string;
  readonly formula: string | null;
}
export interface SourceRow {
  readonly sheet: string;
  readonly row: number;
  readonly cells: readonly SourceCell[];
}
export interface ParsedSheet {
  readonly name: string;
  readonly records: readonly SourceRow[];
  /** Non-empty cells below the header, all of them. */
  readonly totalCells: number;
  /** Cells in rows that hold no client data: numbering, section marks, formulas over empty rows. */
  readonly noiseCells: number;
  /** Template rows: one typed value (e.g. a pre-filled status) and nothing else. Reported, not imported. */
  readonly singles: readonly {
    readonly row: number;
    readonly key: string;
    readonly value: string;
  }[];
  readonly redactedCells: number;
}

const HEADER_ROWS = [3, 4] as const;

export function normKey(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').replace(/\s+/gu, ' ').trim().toUpperCase();
}

function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null;
}

/** exceljs objects: rich text, formula (its cached result), hyperlink text, error code. */
function objectText(o: Record<string, unknown>): string {
  const rich = o['richText'];
  if (Array.isArray(rich)) {
    return scalar(
      rich
        .map((t: unknown) => (isRecord(t) && typeof t['text'] === 'string' ? t['text'] : ''))
        .join(''),
    );
  }
  if ('result' in o) return scalar(o['result']);
  if ('text' in o) return scalar(o['text']);
  if ('error' in o) return scalar(o['error']);
  return JSON.stringify(o);
}

function scalar(v: unknown): string {
  if (v instanceof Date) return isoDate(v);
  if (typeof v === 'number') return Number.isInteger(v) ? String(v) : String(Number(v.toFixed(2)));
  if (typeof v === 'string') return v.replace(/\s+/gu, ' ').trim();
  if (typeof v === 'boolean') return v ? 'SÍ' : 'NO';
  return isRecord(v) ? objectText(v) : '';
}

/** exceljs translates shared formulas, so every formula cell reports its own references. */
function formulaOf(cell: Cell): string | null {
  const f: unknown = cell.formula;
  return typeof f === 'string' && f !== '' ? `=${f}` : null;
}

function headers(ws: Worksheet): Map<number, { key: string; title: string }> {
  const raw = new Map<number, string[]>();
  for (const r of HEADER_ROWS) {
    ws.getRow(r).eachCell({ includeEmpty: false }, (cell, col) => {
      const text = scalar(cell.value);
      if (text !== '') raw.set(col, [...(raw.get(col) ?? []), text]);
    });
  }
  const seen = new Map<string, number>();
  const out = new Map<number, { key: string; title: string }>();
  for (let col = 1; col <= ws.columnCount; col += 1) {
    const letter = ws.getColumn(col).letter;
    const written = (raw.get(col) ?? []).join(' ').trim();
    const title = written !== '' ? written : `Columna ${letter}`;
    const n = (seen.get(normKey(title)) ?? 0) + 1;
    seen.set(normKey(title), n);
    const unique = n === 1 ? title : `${title} (col ${letter})`;
    out.set(col, { key: normKey(unique), title: unique });
  }
  return out;
}

/** Index columns (A/B labelled NUM. or blank) number rows; alone they are not client data. */
function isIndexColumn(col: number, key: string): boolean {
  return col <= 2 && (key === 'NUM.' || key.startsWith('COLUMNA '));
}

const IDENTIFIER_COLUMNS = new Set([
  'VIN',
  'PLACAS',
  'NUMERO PROMOTOR',
  'CURP',
  'NO. DE RECIBO',
  'NO DE RECIBO',
  'NUMERO DE RECIBO',
]);

const IDENTIFIER_PATTERN =
  /^(?:(?:NO\.?|NUM\.?|NUMERO)\s+(?:DE\s+)?)?(?:POLIZA(?:\s+(?:ACTUAL|ANTERIOR|RENOVACION))?|RECIBO\s*\/\s*FOLIO|FOLIO(?:\s+(?:DE\s+)?RECIBO)?|SERIE|MOTOR)$|^CLAVE\s+(?:DE\s+)?(?:EMPLEADO|AGENTE)$|^R\.?F\.?C\.?(?:\s+(?:TIT|COND\.?))?$/u;

/** Identifier columns (policy, receipt/folio, VIN/series, engine, employee/agent keys, RFC) are never card-redacted. */
export function isIdentifierColumn(key: string): boolean {
  const base = key.replace(/\s+\(COL [A-Z]+\)$/u, '');
  return IDENTIFIER_COLUMNS.has(base) || IDENTIFIER_PATTERN.test(base);
}

export function parseSheet(ws: Worksheet): ParsedSheet {
  const head = headers(ws);
  const records: SourceRow[] = [];
  let totalCells = 0;
  let noiseCells = 0;
  let redactedCells = 0;
  const singles: { row: number; key: string; value: string }[] = [];
  ws.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    if (rowNumber <= HEADER_ROWS[1]) return;
    const cells: SourceCell[] = [];
    const typed: SourceCell[] = [];
    row.eachCell({ includeEmpty: false }, (cell, col) => {
      const letter = ws.getColumn(col).letter;
      const h = head.get(col) ?? { key: `COLUMNA ${letter}`, title: `Columna ${letter}` };
      const formula = formulaOf(cell);
      const plain = scalar(cell.value);
      if (plain === '') return;
      const { text, redacted } = isIdentifierColumn(h.key)
        ? { text: plain, redacted: false }
        : redactCard(plain);
      if (redacted) redactedCells += 1;
      const source: SourceCell = { col: letter, key: h.key, title: h.title, value: text, formula };
      cells.push(source);
      if (!isIndexColumn(col, h.key) && formula === null) typed.push(source);
    });
    totalCells += cells.length;
    // A client row has many typed values; a template row has at most one pre-filled default.
    if (typed.length >= 2) records.push({ sheet: ws.name, row: rowNumber, cells });
    else {
      noiseCells += cells.length;
      for (const c of typed) singles.push({ row: rowNumber, key: c.key, value: c.value });
    }
  });
  return { name: ws.name, records, totalCells, noiseCells, singles, redactedCells };
}
