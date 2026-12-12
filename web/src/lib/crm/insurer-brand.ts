// Which logo goes next to an insurer's name (owner, 2026-12-12: option A, logo + name in a neutral
// box). Names come as the data has them ("GNP", "Quálitas", "Qualitas", "La Latino Seguros"…), so the
// match ignores accents, case and extra words. Insurers without a logo get null: the UI shows an initial.

export interface InsurerBrand {
  /** Served from `public/insurers/`. */
  readonly logo: string;
}

const BRANDS: readonly { readonly match: RegExp; readonly brand: InsurerBrand }[] = [
  { match: /\bGNP\b|GRUPO NACIONAL PROVINCIAL/u, brand: { logo: '/insurers/gnp.svg' } },
  { match: /QUALITAS/u, brand: { logo: '/insurers/qualitas.png' } },
  { match: /LATINO/u, brand: { logo: '/insurers/latino.png' } },
];

const key = (name: string): string => name.normalize('NFD').replace(/\p{M}/gu, '').toUpperCase();

export function insurerBrand(name: string): InsurerBrand | null {
  const k = key(name);
  return BRANDS.find(({ match }) => match.test(k))?.brand ?? null;
}

/** The letter shown when an insurer has no logo. */
export function insurerInitial(name: string): string {
  const first = key(name).trim().charAt(0);
  return first === '' ? '?' : first;
}
