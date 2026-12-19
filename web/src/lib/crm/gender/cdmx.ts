import catalog from './cdmx.json';
import type { Gender } from './rules';

type LocalResult = Gender | 'pending';
const byName = new Map<string, LocalResult>();
for (const group of ['femenino', 'masculino', 'pending'] as const) {
  for (const name of catalog[group].split(' ')) byName.set(name, group);
}

/** The source is uppercase ASCII. Strip vowel accents; preserve distinct letters such as Ñ. */
export function cdmxGender(normalizedName: string): LocalResult | undefined {
  const name = normalizedName
    .normalize('NFD')
    .replace(/[\u0301\u0308]/gu, '')
    .normalize('NFC');
  return byName.get(name);
}

/** Suggests for a compound given name only when every name agrees on the same gender. */
export function cdmxCompoundGender(names: readonly string[]): Gender | undefined {
  let agreed: Gender | undefined;
  for (const name of names) {
    const result = cdmxGender(name);
    if (result !== 'femenino' && result !== 'masculino') return undefined;
    if (agreed !== undefined && agreed !== result) return undefined;
    agreed = result;
  }
  return agreed;
}
