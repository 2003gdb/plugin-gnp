// Fuzzy search for the CRM (owner, 2026-12-14): one or two typos still find the person, and the closest
// match comes first. Pure and browser-safe. Every word of the query must match a word of the text.

/**
 * Lowercase, no accents, no dashes (plates), wildcards and separators turned into spaces. The database
 * builds `contacts.search_text` the same way.
 */
export function normalizeSearch(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/-/g, '')
    .replace(/[,()%_*\\:."']/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Typos allowed in a word: none up to 3 letters, one for 4 or 5, two from 6. */
const allowedTypos = (length: number): number => (length <= 3 ? 0 : length <= 5 ? 1 : 2);

const PREFIX = 1;
const INSIDE = 0.9;
const TYPO_BASE = 0.8;
const TYPO_COST = 0.15;

const at = (cells: readonly number[], k: number): number => cells[k] ?? Number.POSITIVE_INFINITY;

/** Edits (insert, delete, replace, swap of two letters) between a and b; above `max` it may stop early. */
export function editDistance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let older: number[] = [];
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      const replace = at(prev, j - 1) + (a[i - 1] === b[j - 1] ? 0 : 1);
      let d = Math.min(at(prev, j) + 1, at(row, j - 1) + 1, replace);
      if (a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d = Math.min(d, at(older, j - 2) + 1);
      row.push(d);
    }
    if (Math.min(...row) > max) return max + 1;
    older = prev;
    prev = row;
  }
  return at(prev, b.length);
}

/** How well one query word matches one text word: 0 for no match. */
function wordScore(token: string, word: string, typos: number): number {
  if (word.startsWith(token)) return PREFIX;
  if (word.includes(token)) return INSIDE;
  if (typos === 0) return 0;
  const near = Math.min(
    editDistance(token, word, typos),
    editDistance(token, word.slice(0, token.length), typos),
  );
  return near > typos ? 0 : TYPO_BASE - TYPO_COST * near;
}

const JOINED = 0.95;

/**
 * What a query word can match: each word of the text, and each pair of neighbouring words glued
 * together ("alma" + "alejandra"), for a missing space. Glued ones score a little lower than the
 * same words typed apart.
 */
function candidates(words: readonly string[]): [string, number][] {
  const out: [string, number][] = words.map((word) => [word, 1]);
  for (let i = 0; i + 1 < words.length; i++)
    out.push([`${words[i] ?? ''}${words[i + 1] ?? ''}`, JOINED]);
  return out;
}

/**
 * Scores texts against one query. The score is 0 when it does not match and up to 1 when every word
 * is there as typed; a typo costs more than a substring. Numbers never match loosely: a wrong digit
 * would show another client.
 */
export function fuzzyMatcher(query: string): (text: string) => number {
  const tokens = normalizeSearch(query).split(' ').filter(Boolean);
  const typos = tokens.map((t) => (/\p{L}/u.test(t) ? allowedTypos(t.length) : 0));
  return (text) => {
    if (tokens.length === 0) return 0;
    const options = candidates(normalizeSearch(text).split(' '));
    let total = 0;
    for (const [i, token] of tokens.entries()) {
      let best = 0;
      for (const [word, factor] of options) {
        best = Math.max(best, wordScore(token, word, typos[i] ?? 0) * factor);
        if (best === PREFIX) break;
      }
      if (best === 0) return 0;
      total += best;
    }
    return total / tokens.length;
  };
}

/** The items that match, closest first; equal scores keep their order. */
export function rankMatches<T>(
  items: readonly T[],
  query: string,
  text: (item: T) => string,
): { readonly item: T; readonly score: number }[] {
  const match = fuzzyMatcher(query);
  return items
    .map((item, at) => ({ item, score: match(text(item)), at }))
    .filter((r) => r.score > 0)
    .sort((a, b) => (a.score === b.score ? a.at - b.at : b.score - a.score))
    .map(({ item, score }) => ({ item, score }));
}
