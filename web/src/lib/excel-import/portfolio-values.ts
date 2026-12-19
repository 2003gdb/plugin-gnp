// Reading single Excel values into typed fields. Uses tolerant MX date parsing and clean omission on junk.
import { parseTolerantDate } from './deduce.ts';
import { normKey, type SourceRow } from './sheet.ts';

export type Read<T> = { ok: true; value: T | null } | { ok: false };

const empty = <T>(): Read<T> => ({ ok: true, value: null });

/** The cell under a header (normalized like sheet.ts keys), or undefined. */
export function cellAt(row: SourceRow, header: string): SourceRow['cells'][number] | undefined {
  const key = normKey(header);
  return row.cells.find((c) => c.key === key);
}

export function text(raw: string, max: number): Read<string> {
  const v = raw.trim();
  if (v === '') return empty();
  return v.length <= max ? { ok: true, value: v } : { ok: false };
}

export function money(raw: string): Read<number> {
  const v = raw.replace(/[$\s,]/gu, '');
  if (v === '') return empty();
  if (!/^-?\d+(\.\d+)?$/u.test(v)) return { ok: false };
  return { ok: true, value: Math.round(Number(v) * 100) / 100 };
}

export function integer(raw: string, min: number, max: number): Read<number> {
  const v = raw.trim();
  if (v === '') return empty();
  if (!/^\d+$/u.test(v)) return { ok: false };
  const n = Number(v);
  return n >= min && n <= max ? { ok: true, value: n } : { ok: false };
}

export function date(raw: string, anchorStartOn?: string | null): Read<string> {
  const typed = raw.trim();
  if (typed === '') return empty();
  const parsed = parseTolerantDate(typed, anchorStartOn);
  return parsed === null ? { ok: false } : { ok: true, value: parsed };
}

/** Mexican postal code: 5 digits. A 4-digit number lost its leading zero in Excel. */
export function postalCode(raw: string): Read<string> {
  const v = raw.trim();
  if (v === '') return empty();
  if (/^\d{5}$/u.test(v)) return { ok: true, value: v };
  if (/^\d{4}$/u.test(v)) return { ok: true, value: `0${v}` };
  return { ok: false };
}

/**
 * From an RFC: person type by length, and for a persona física the birth date (letters + AAMMDD). The
 * century is the latest one that makes the person at least 16 years old on `today`.
 */
export function fromRfc(
  rfc: string | null,
  today: string,
): { personType: 'fisica' | 'moral' | null; birthDate: string | null } {
  if (rfc === null) return { personType: null, birthDate: null };
  const fisica = /^[A-ZÑ&]{4}(\d{6})(?:[A-Z0-9]{3})?$/u.exec(rfc);
  if (fisica === null) {
    return {
      personType: /^[A-ZÑ&]{3}\d{6}(?:[A-Z0-9]{3})?$/u.test(rfc) ? 'moral' : null,
      birthDate: null,
    };
  }
  const digits = fisica[1] ?? '';
  const [yy, mm, dd] = [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4, 6)];
  const latest = Number(today.slice(0, 4)) - 16;
  const year = 2000 + Number(yy) <= latest ? 2000 + Number(yy) : 1900 + Number(yy);
  const iso = `${String(year)}-${mm}-${dd}`;
  const read = date(iso);
  return { personType: 'fisica', birthDate: read.ok ? read.value : null };
}

/** Words of a name, for comparing two spellings of the same person (order and accents ignored). */
export function nameBag(name: string): string {
  return normKey(name)
    .replace(/[^A-Z0-9Ñ ]/gu, '')
    .split(' ')
    .filter((w) => w !== '')
    .sort()
    .join(' ');
}

const NON_NAME_WORDS = new Set([
  'PAGADA',
  'PAGADO',
  'PENDIENTE',
  'CANCELADA',
  'CANCELADO',
  'LIQUIDADA',
  'RENOVACION',
  'NUEVA',
]);
const CORPORATE_SUFFIX_RE =
  /\b(S\.?A\.?\s+DE\s+C\.?V\.?|S\.?\s+DE\s+R\.?L\.?|S\.?C\.?|A\.?C\.?)\b/u;

/** Looks like a person's full name (or Mexican company name): 2+ letter words, not status/codes. */
export function looksLikeName(value: string): boolean {
  const key = normKey(value);
  if (key === '' || NON_NAME_WORDS.has(key)) return false;
  if (CORPORATE_SUFFIX_RE.test(key)) return true;
  const words = key.split(' ').filter((w) => w !== '');
  return (
    words.length >= 2 &&
    words.every((w) => /^[A-ZÑ.]+$/u.test(w)) &&
    !words.every((w) => NON_NAME_WORDS.has(w))
  );
}
