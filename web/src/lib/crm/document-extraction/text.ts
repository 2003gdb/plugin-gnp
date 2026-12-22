// Small text helpers shared by the INE and policy readers. OCR text arrives with stray accents, mixed
// case and broken spacing; labels are matched without accents, values keep what the document says.

/** Upper case, accents removed (Ñ kept), spaces collapsed. For matching labels, not for values. */
export function fold(text: string): string {
  return text
    .toUpperCase()
    .replace(/Ñ/gu, '\uE000')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/\uE000/gu, 'Ñ')
    .replace(/[ \t]+/gu, ' ')
    .trim();
}

/** Non-empty lines, each trimmed. */
export function lines(text: string): string[] {
  return text
    .split(/\r?\n/u)
    .map((line) => line.replace(/[ \t]+/gu, ' ').trim())
    .filter((line) => line !== '');
}

/**
 * The CURP's 18-character shape, same as the contacts_curp_check constraint (check digit apart). Kept
 * here, in a file with no imports, so the portfolio fields can share it without an import cycle.
 */
export const CURP_SHAPE = /^[A-Z]{4}\d{6}[HMX][A-Z]{5}[0-9A-Z]\d$/u;

const SMALL_WORDS = new Set(['DE', 'DEL', 'LA', 'LAS', 'LOS', 'Y', 'VAN', 'VON', 'DA']);

/** "GOMEZ DE LA MORA" → "Gomez de la Mora". The INE prints names in capitals. */
export function titleCase(text: string): string {
  return text
    .trim()
    .split(/\s+/u)
    .map((word, i) =>
      i > 0 && SMALL_WORDS.has(word.toUpperCase())
        ? word.toLowerCase()
        : word.charAt(0).toUpperCase() + word.slice(1).toLowerCase(),
    )
    .join(' ');
}

export interface NameWords {
  /** Title-cased words that look like a name; empty when none do. */
  readonly value: string;
  /** Something was cut (punctuation, digits, a stray one- or two-letter mark): the agent reviews. */
  readonly noisy: boolean;
}

/**
 * A name line as OCR reads it, cleaned to letters only. Commas, apostrophes, digits and lone marks such
 * as "SN" come from the card's background, not from the name, so they are dropped and flagged.
 */
export function nameWords(line: string): NameWords {
  let noisy = false;
  const words: string[] = [];
  for (const raw of fold(line).split(' ')) {
    const word = raw.replace(/[^A-ZÑ]/gu, '');
    if (word !== raw) noisy = true;
    if (/\d/u.test(raw) || (word.length <= 2 && !SMALL_WORDS.has(word))) {
      if (raw !== '') noisy = true;
      continue;
    }
    words.push(word);
  }
  return { value: titleCase(words.join(' ')), noisy };
}

const pad = (n: number): string => String(n).padStart(2, '0');

/** A real calendar date as YYYY-MM-DD, or undefined. */
export function isoDate(year: number, month: number, day: number): string | undefined {
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  )
    return undefined;
  return `${String(year)}-${pad(month)}-${pad(day)}`;
}

const MONTHS: Readonly<Record<string, number>> = {
  ENE: 1,
  FEB: 2,
  MAR: 3,
  ABR: 4,
  MAY: 5,
  JUN: 6,
  JUL: 7,
  AGO: 8,
  SEP: 9,
  SET: 9,
  OCT: 10,
  NOV: 11,
  DIC: 12,
};

const NUMERIC_DATE = /\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})\b/gu;
const NAMED_DATE =
  /\b(\d{1,2})(?:[/.-]|\s+DE\s+|\s+)([A-Z]{3})[A-Z]*\.?(?:[/.-]|\s+DE(?:L)?\s+|\s+)(\d{4})\b/gu;

/** Every date written as dd/mm/aaaa, dd-MMM-aaaa or "15 de enero de 2026", in reading order. */
export function findDates(text: string): string[] {
  const folded = fold(text);
  const found: { at: number; iso: string }[] = [];
  for (const m of folded.matchAll(NUMERIC_DATE)) {
    const iso = isoDate(Number(m[3]), Number(m[2]), Number(m[1]));
    if (iso !== undefined) found.push({ at: m.index, iso });
  }
  for (const m of folded.matchAll(NAMED_DATE)) {
    const month = MONTHS[m[2] ?? ''];
    const iso = month === undefined ? undefined : isoDate(Number(m[3]), month, Number(m[1]));
    if (iso !== undefined) found.push({ at: m.index, iso });
  }
  return found.sort((a, b) => a.at - b.at).map(({ iso }) => iso);
}
