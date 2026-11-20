// The address of an agent's public page: /agente/<slug>, made from their name.

const MAX_LENGTH = 48;
const FALLBACK = 'agente';
const DIACRITICS = /[̀-ͯ]/g;

/** Shape the database accepts (the check on agents.slug) and the route validates before querying. */
export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** "César Díaz López" -> "cesar-diaz-lopez". Empty when the name has no letter or digit. */
export function slugify(name: string): string {
  return name
    .normalize('NFD')
    .replace(DIACRITICS, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, MAX_LENGTH)
    .replace(/-+$/, '');
}

/**
 * The slug to try on each attempt: the name first, then the name with a counter
 * ("cesar-diaz", "cesar-diaz-2", "cesar-diaz-3"), for agents who share a name.
 */
export function slugCandidate(name: string, attempt: number): string {
  const slug = slugify(name);
  const base = slug === '' ? FALLBACK : slug;
  return attempt === 0 ? base : `${base}-${String(attempt + 1)}`;
}
