// Carrier-agnostic table shape plus helpers shared by every report parser.
import type { HeaderMappingProposal } from '../types.ts';
import { normalizeHeaderKey } from './values.ts';

export interface TableRow {
  /** 1-based row number in the source file (for PII-free error reporting). */
  readonly rowNumber: number;
  readonly values: readonly string[];
}

export interface Table {
  readonly headers: readonly string[];
  readonly rows: readonly TableRow[];
}

export const EMPTY_TABLE: Table = { headers: [], rows: [] };

/** Maps canonical field names to column indices using a detected or user-confirmed mapping. */
export function resolveColumnIndices(
  headers: readonly string[],
  mapping: HeaderMappingProposal,
): ReadonlyMap<string, number> {
  const normToIndex = new Map<string, number>();
  headers.forEach((header, idx) => {
    const key = normalizeHeaderKey(header);
    if (!normToIndex.has(key)) normToIndex.set(key, idx);
  });

  const fieldToIndex = new Map<string, number>();
  for (const entry of mapping) {
    const exactIdx = headers.indexOf(entry.matchedHeader);
    if (exactIdx !== -1) {
      fieldToIndex.set(entry.canonicalField, exactIdx);
      continue;
    }
    const normIdx = normToIndex.get(normalizeHeaderKey(entry.matchedHeader));
    if (normIdx !== undefined) fieldToIndex.set(entry.canonicalField, normIdx);
  }
  return fieldToIndex;
}

/** Turns a user-confirmed `{ canonicalField: header }` record into a mapping proposal. */
export function buildMappingFromConfirmed(
  confirmedMapping: Readonly<Record<string, string>>,
): HeaderMappingProposal {
  return Object.entries(confirmedMapping).map(([canonicalField, matchedHeader]) => ({
    canonicalField,
    matchedHeader,
    confidence: 'exact' as const,
  }));
}

/** Header-keyed copy of a row (headers that are empty are dropped). */
export function buildRawRow(
  headers: readonly string[],
  values: readonly string[],
): Readonly<Record<string, string>> {
  const out: Record<string, string> = {};
  for (let i = 0; i < headers.length; i += 1) {
    const header = headers[i];
    if (header !== undefined && header !== '') out[header] = values[i] ?? '';
  }
  return out;
}

/** Raw cell text for a canonical field, or `''` when the field is unmapped. */
export function cellValue(
  row: TableRow,
  indices: ReadonlyMap<string, number>,
  field: string,
): string {
  const idx = indices.get(field);
  if (idx === undefined) return '';
  return row.values[idx] ?? '';
}
