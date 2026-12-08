// Pure RFC-4180 CSV parser with UTF-8/Windows-1252 decoding, BOM stripping,
// IBM WebSEAL <SCRIPT> preamble stripping, safe limits, and CSV formula-injection escaping.

export const MAX_CSV_BYTES = 15 * 1024 * 1024;
export const MAX_CSV_ROWS = 50_000;

export type CsvErrorCode = 'file_too_large' | 'too_many_rows' | 'unterminated_quote';

export interface ParsedCsvRow {
  readonly rowNumber: number;
  readonly values: readonly string[];
}

export interface ParsedCsvSuccess {
  readonly ok: true;
  readonly headers: readonly string[];
  readonly headerRowNumber: number;
  readonly rows: readonly ParsedCsvRow[];
  readonly websealPreambleStripped: boolean;
  readonly decodedWithFallbackEncoding: boolean;
}

export type ParsedCsvResult =
  ParsedCsvSuccess | { readonly ok: false; readonly code: CsvErrorCode };

const FORMULA_TRIGGER = /^[=+\-@\t\r]/u;
const SCRIPT_OPEN = /^\s*<script\b/iu;
const SCRIPT_CLOSE = /<\/script\s*>/iu;

/**
 * Neutralizes spreadsheet formula injection (leading `=`, `+`, `-`, `@`, `\t`, `\r`)
 * by prefixing a single quote before re-exporting a cell to CSV.
 */
export function escapeCsvFormulaCell(value: string): string {
  return FORMULA_TRIGGER.test(value) ? `'${value}` : value;
}

function decodeText(
  input: Uint8Array | string,
):
  | { readonly ok: true; readonly text: string; readonly fallback: boolean }
  | { readonly ok: false; readonly code: 'file_too_large' } {
  if (typeof input === 'string') {
    const byteLength = new TextEncoder().encode(input).byteLength;
    if (byteLength > MAX_CSV_BYTES) return { ok: false, code: 'file_too_large' };
    return { ok: true, text: input, fallback: false };
  }

  if (input.byteLength > MAX_CSV_BYTES) return { ok: false, code: 'file_too_large' };

  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(input);
    return { ok: true, text, fallback: false };
  } catch {
    const text = new TextDecoder('windows-1252').decode(input);
    return { ok: true, text, fallback: true };
  }
}

function stripBom(text: string): string {
  return text.startsWith('\ufeff') ? text.slice(1) : text;
}

interface StrippedPreamble {
  readonly content: string;
  readonly startLine: number;
  readonly stripped: boolean;
}

function advanceLineEnd(text: string, index: number): number {
  let cursor = index;
  while (cursor < text.length && text[cursor] !== '\n' && text[cursor] !== '\r') {
    cursor += 1;
  }
  if (text[cursor] === '\r' && text[cursor + 1] === '\n') return cursor + 2;
  if (text[cursor] === '\n' || text[cursor] === '\r') return cursor + 1;
  return cursor;
}

function readNextLine(
  text: string,
  start: number,
): { readonly line: string; readonly next: number } {
  const next = advanceLineEnd(text, start);
  const raw = text.slice(start, next).replace(/\r?\n$|\r$/u, '');
  return { line: raw, next };
}

function stripWebsealPreamble(text: string): StrippedPreamble {
  let cursor = 0;
  let lineNumber = 1;
  let stripped = false;
  let insideScript = false;

  while (cursor < text.length) {
    const { line, next } = readNextLine(text, cursor);
    if (insideScript) {
      cursor = next;
      lineNumber += 1;
      if (SCRIPT_CLOSE.test(line)) insideScript = false;
      continue;
    }
    if (SCRIPT_OPEN.test(line)) {
      stripped = true;
      cursor = next;
      lineNumber += 1;
      if (!SCRIPT_CLOSE.test(line)) insideScript = true;
      continue;
    }
    if (stripped && line.trim() === '') {
      cursor = next;
      lineNumber += 1;
      continue;
    }
    break;
  }

  return { content: text.slice(cursor), startLine: lineNumber, stripped };
}

interface TokenizerState {
  readonly records: ParsedCsvRow[];
  currentFields: string[];
  currentField: string;
  inQuotes: boolean;
  fieldStarted: boolean;
  recordStartLine: number;
  currentLine: number;
}

function isRowBlank(values: readonly string[]): boolean {
  return values.every((cell) => cell.trim() === '');
}

function commitRecord(state: TokenizerState): boolean {
  state.currentFields.push(state.currentField);
  if (!isRowBlank(state.currentFields)) {
    // Allow 1 header row + MAX_CSV_ROWS data rows.
    if (state.records.length >= MAX_CSV_ROWS + 1) return false;
    state.records.push({
      rowNumber: state.recordStartLine,
      values: state.currentFields,
    });
  }
  state.currentFields = [];
  state.currentField = '';
  state.fieldStarted = false;
  return true;
}

function stepQuotedChar(text: string, index: number, state: TokenizerState): number {
  const ch = text[index] ?? '';
  if (ch === '"') {
    if (text[index + 1] === '"') {
      state.currentField += '"';
      return index + 2;
    }
    state.inQuotes = false;
    return index + 1;
  }
  if (ch === '\r' && text[index + 1] === '\n') {
    state.currentField += '\n';
    state.currentLine += 1;
    return index + 2;
  }
  if (ch === '\n' || ch === '\r') {
    state.currentField += '\n';
    state.currentLine += 1;
    return index + 1;
  }
  state.currentField += ch;
  return index + 1;
}

function stepUnquotedChar(
  text: string,
  index: number,
  state: TokenizerState,
): { readonly next: number; readonly overflow: boolean } {
  const ch = text[index] ?? '';
  if (ch === '"' && !state.fieldStarted) {
    state.inQuotes = true;
    state.fieldStarted = true;
    return { next: index + 1, overflow: false };
  }
  if (ch === ',') {
    state.currentFields.push(state.currentField);
    state.currentField = '';
    state.fieldStarted = false;
    return { next: index + 1, overflow: false };
  }
  if (ch === '\r' || ch === '\n') {
    const next = ch === '\r' && text[index + 1] === '\n' ? index + 2 : index + 1;
    const withinLimit = commitRecord(state);
    state.currentLine += 1;
    state.recordStartLine = state.currentLine;
    return { next, overflow: !withinLimit };
  }
  state.currentField += ch;
  state.fieldStarted = true;
  return { next: index + 1, overflow: false };
}

function tokenizeCsv(
  text: string,
  startLine: number,
):
  | { readonly ok: true; readonly records: readonly ParsedCsvRow[] }
  | { readonly ok: false; readonly code: 'too_many_rows' | 'unterminated_quote' } {
  const state: TokenizerState = {
    records: [],
    currentFields: [],
    currentField: '',
    inQuotes: false,
    fieldStarted: false,
    recordStartLine: startLine,
    currentLine: startLine,
  };

  let index = 0;
  while (index < text.length) {
    if (state.inQuotes) {
      index = stepQuotedChar(text, index, state);
      continue;
    }
    const result = stepUnquotedChar(text, index, state);
    if (result.overflow) return { ok: false, code: 'too_many_rows' };
    index = result.next;
  }

  if (state.inQuotes) return { ok: false, code: 'unterminated_quote' };
  if (state.currentFields.length > 0 || state.fieldStarted) {
    if (!commitRecord(state)) return { ok: false, code: 'too_many_rows' };
  }
  return { ok: true, records: state.records };
}

/**
 * Parses a CSV buffer or string strictly according to RFC 4180, removing UTF-8 BOM and
 * leading IBM WebSEAL `<SCRIPT>` preamble lines, and enforcing size/row limits.
 */
export function parseCsv(input: Uint8Array | string): ParsedCsvResult {
  const decoded = decodeText(input);
  if (!decoded.ok) return decoded;

  const withoutBom = stripBom(decoded.text);
  const preamble = stripWebsealPreamble(withoutBom);
  const tokenized = tokenizeCsv(preamble.content, preamble.startLine);
  if (!tokenized.ok) return tokenized;

  const headerRecord = tokenized.records[0];
  if (headerRecord === undefined) {
    return {
      ok: true,
      headers: [],
      headerRowNumber: preamble.startLine,
      rows: [],
      websealPreambleStripped: preamble.stripped,
      decodedWithFallbackEncoding: decoded.fallback,
    };
  }

  return {
    ok: true,
    headers: headerRecord.values.map((h) => h.trim()),
    headerRowNumber: headerRecord.rowNumber,
    rows: tokenized.records.slice(1),
    websealPreambleStripped: preamble.stripped,
    decodedWithFallbackEncoding: decoded.fallback,
  };
}
