// Shared by the local catalogue generator and the optional remote provider.
export type Gender = 'femenino' | 'masculino';

export function isGender(value: unknown): value is Gender {
  return value === 'femenino' || value === 'masculino';
}

const CONNECTORS: ReadonlySet<string> = new Set(['DE', 'DEL', 'LA', 'LAS', 'LOS', 'Y']);

/** A connector left at the start or end ("de Ana") means the name was not split cleanly. */
export function isConnector(name: string): boolean {
  return CONNECTORS.has(name);
}

/** Only a single structured given name is eligible for an external lookup. */
export function normalizeGivenName(raw: string): string | null {
  const name = raw.trim().normalize('NFC');
  return /^\p{Script=Latin}{2,40}$/u.test(name) ? name.toLocaleUpperCase('es-MX') : null;
}

/** Splits structured given names for local consensus checks, ignoring inner Spanish connectors. */
export function parseGivenNames(raw: string): readonly string[] | null {
  const parts = raw
    .trim()
    .normalize('NFC')
    .split(/\s+/u)
    .filter((part) => part !== '');
  if (parts.length === 0) return null;
  const names: string[] = [];
  for (const [index, part] of parts.entries()) {
    const upper = part.toLocaleUpperCase('es-MX');
    const isInner = index > 0 && index < parts.length - 1;
    if (isInner && CONNECTORS.has(upper)) continue;
    const normalized = normalizeGivenName(part);
    if (normalized === null) return null;
    names.push(normalized);
  }
  return names.length >= 1 && names.length <= 4 ? names : null;
}

export function meetsThreshold(probability: number, count: number): boolean {
  return probability >= 0.95 && probability <= 1 && Number.isSafeInteger(count) && count >= 100;
}
