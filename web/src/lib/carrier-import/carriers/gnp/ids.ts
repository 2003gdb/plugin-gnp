// GNP identifier rules: 14-digit policy numbers and 12-digit receipt folios.
import { isScientificNotation } from '../../core/values.ts';
import type { Read } from '../../types.ts';

const GNP_POLICY_DIGITS = /^\d{14}$/u;
const GNP_FOLIO_DIGITS = /^\d{12}$/u;

/**
 * Validates a GNP policy number: exact 14 digits preserving leading zeros.
 * Never redacts Luhn-valid policy numbers; explicitly flags scientific-notation corruption.
 */
export function parseGnpPolicyNumber(
  raw: string,
): Read<string, 'empty' | 'scientific_notation_corrupted' | 'invalid_policy_number'> {
  const trimmed = raw.trim();
  if (trimmed === '') return { ok: false, code: 'empty' };
  if (isScientificNotation(trimmed)) return { ok: false, code: 'scientific_notation_corrupted' };
  if (!GNP_POLICY_DIGITS.test(trimmed)) return { ok: false, code: 'invalid_policy_number' };
  return { ok: true, value: trimmed };
}

/**
 * Validates a GNP receipt folio: exact 12 digits preserving leading zeros.
 * Explicitly flags scientific-notation corruption.
 */
export function parseGnpFolio(
  raw: string,
): Read<string, 'empty' | 'scientific_notation_corrupted' | 'invalid_folio'> {
  const trimmed = raw.trim();
  if (trimmed === '') return { ok: false, code: 'empty' };
  if (isScientificNotation(trimmed)) return { ok: false, code: 'scientific_notation_corrupted' };
  if (!GNP_FOLIO_DIGITS.test(trimmed)) return { ok: false, code: 'invalid_folio' };
  return { ok: true, value: trimmed };
}

/**
 * Parses `Póliza renovada` in GNP Renovaciones: `''` or `'0'` means not yet renewed (`null`);
 * any other value must be a valid 14-digit GNP policy number.
 */
export function parseOptionalGnpRenewalPolicy(
  raw: string,
): Read<string | null, 'scientific_notation_corrupted' | 'invalid_policy_number'> {
  const trimmed = raw.trim();
  if (trimmed === '' || trimmed === '0') return { ok: true, value: null };
  const parsed = parseGnpPolicyNumber(trimmed);
  if (parsed.ok) return { ok: true, value: parsed.value };
  return {
    ok: false,
    code:
      parsed.code === 'scientific_notation_corrupted'
        ? 'scientific_notation_corrupted'
        : 'invalid_policy_number',
  };
}

/** Cell check for a (possibly Excel-corrupted) 14-digit policy column. */
export function looksLikeGnpPolicy(value: string): boolean {
  return parseGnpPolicyNumber(value).ok || isScientificNotation(value);
}

/** Cell check for a (possibly Excel-corrupted) 12-digit folio column. */
export function looksLikeGnpFolio(value: string): boolean {
  return parseGnpFolio(value).ok || isScientificNotation(value);
}
