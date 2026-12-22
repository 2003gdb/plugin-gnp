import catalog from './cdmx.json';
import type { Gender } from './rules';

type LocalResult = Gender | 'pending';
const byName = new Map<string, LocalResult>();
for (const group of ['femenino', 'masculino', 'pending'] as const) {
  for (const name of catalog[group].split(' ')) byName.set(name, group);
}

// The source counts each part of a compound name on its own, so the women's "María José"
// pushes JOSE below the threshold. Alone or first, both are clear in practice.
const CORRECTIONS: ReadonlyMap<string, Gender> = new Map([
  ['JOSE', 'masculino'],
  ['MA', 'femenino'], // "Ma." for María
]);

// Names Mexicans also give as a second name to the other gender: José María, María José,
// María de Jesús, José Guadalupe, José del Carmen. After the first name they decide nothing.
const EITHER_AFTER_FIRST: ReadonlySet<string> = new Set([
  'MARIA',
  'JOSE',
  'JESUS',
  'GUADALUPE',
  'CARMEN',
  'ROSARIO',
  'ANGELES',
  'LUZ',
  'DOLORES',
  'CONCEPCION',
  'SOCORRO',
  'MERCEDES',
  'PILAR',
  'CRUZ',
  'TRINIDAD',
  'REFUGIO',
  'ASCENCION',
]);

const clear = (result: LocalResult | undefined): result is Gender =>
  result === 'femenino' || result === 'masculino';

/** The source is uppercase ASCII. Strip vowel accents; preserve distinct letters such as Ñ. */
function plain(normalizedName: string): string {
  return normalizedName
    .normalize('NFD')
    .replace(/[\u0301\u0308]/gu, '')
    .normalize('NFC');
}

export function cdmxGender(normalizedName: string): LocalResult | undefined {
  const name = plain(normalizedName);
  return CORRECTIONS.get(name) ?? byName.get(name);
}

/** The source registered this given name at all, whatever its gender. */
export const isRegisteredGivenName = (normalizedName: string): boolean =>
  cdmxGender(normalizedName) !== undefined;

/** Genders of the later names that can decide: clear and not used for both genders. */
function laterGenders(names: readonly string[]): ReadonlySet<Gender> {
  const genders = new Set<Gender>();
  for (const name of names) {
    const result = cdmxGender(name);
    if (clear(result) && !EITHER_AFTER_FIRST.has(plain(name))) genders.add(result);
  }
  return genders;
}

/**
 * A compound given name takes the gender of its first name (José Luis, María de Jesús).
 * A later name of the other gender (Gary Yoselin) means no suggestion. When the first name
 * is ambiguous or unknown (Guadalupe Fabiola), the later names decide if they agree.
 */
export function cdmxCompoundGender(names: readonly string[]): Gender | undefined {
  const [first, ...rest] = names;
  if (first === undefined) return undefined;
  const later = laterGenders(rest);
  const lead = cdmxGender(first);
  if (clear(lead))
    return later.size === 0 || (later.size === 1 && later.has(lead)) ? lead : undefined;
  const [only] = later;
  return later.size === 1 ? only : undefined;
}
