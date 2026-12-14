// Quálitas identifier rules: 10-digit policy and receipt numbers, 6-digit endorsements and the
// 18-digit key ramo(2) + policy(10) + endorsement(6) some reports use.
import { isScientificNotation } from '../../core/values.ts';
import type { Read } from '../../types.ts';

type IdError = 'empty' | 'scientific_notation_corrupted' | 'invalid_id';

function exactDigits(raw: string, pattern: RegExp): Read<string, IdError> {
  const trimmed = raw.trim();
  if (trimmed === '') return { ok: false, code: 'empty' };
  if (isScientificNotation(trimmed)) return { ok: false, code: 'scientific_notation_corrupted' };
  return pattern.test(trimmed) ? { ok: true, value: trimmed } : { ok: false, code: 'invalid_id' };
}

/** Policy number: exactly 10 digits, leading zeros kept. */
export function parseQualitasPolicy(raw: string): Read<string, IdError> {
  return exactDigits(raw, /^\d{10}$/u);
}

/** Receipt number (`CTRL. NUM`, `NUMERO RECIBO`): exactly 10 digits, leading zeros kept. */
export function parseQualitasFolio(raw: string): Read<string, IdError> {
  return exactDigits(raw, /^\d{10}$/u);
}

/** Endorsement number: exactly 6 digits (`000000` is the base policy). */
export function parseQualitasEndorsement(raw: string): Read<string, IdError> {
  return exactDigits(raw, /^\d{6}$/u);
}

/** Splits the 18-digit key into policy (10 digits) and endorsement (6 digits). */
export function parseQualitasPolicyKey(
  raw: string,
): Read<{ readonly policy: string; readonly endorsement: string }, IdError> {
  const key = exactDigits(raw, /^\d{18}$/u);
  if (!key.ok) return key;
  return {
    ok: true,
    value: { policy: key.value.slice(2, 12), endorsement: key.value.slice(12) },
  };
}
