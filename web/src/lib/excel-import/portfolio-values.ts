// Reading single Excel values into typed fields. A value that does not read cleanly is never guessed:
// the caller keeps the cell as written ("Más datos") and adds a review note.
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

export function date(raw: string): Read<string> {
  const typed = raw.trim();
  if (typed === '') return empty();
  // Excel dates arrive as YYYY-MM-DD; a date typed as text in Mexico is DD/MM/YYYY.
  const mx = /^(\d{2})\/(\d{2})\/(\d{4})$/u.exec(typed);
  const v = mx === null ? typed : `${mx[3] ?? ''}-${mx[2] ?? ''}-${mx[1] ?? ''}`;
  if (!/^\d{4}-\d{2}-\d{2}$/u.test(v)) return { ok: false };
  const t = Date.parse(`${v}T00:00:00Z`);
  return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === v
    ? { ok: true, value: v }
    : { ok: false };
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

/** Looks like a person's full name: two or more words, letters only. */
export function looksLikeName(value: string): boolean {
  const words = normKey(value)
    .split(' ')
    .filter((w) => w !== '');
  return words.length >= 2 && words.every((w) => /^[A-ZÑ.]+$/u.test(w));
}
