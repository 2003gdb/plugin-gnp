// International E.164 phone normalizer and WhatsApp identity matching keys.
// Pure functions: zero I/O, zero PII in error codes.
import type { Read } from '../types.ts';

export type PhoneErrorCode =
  'empty' | 'invalid_characters' | 'invalid_country_code' | 'missing_area_code' | 'invalid_length';

const ALLOWED_PHONE_CHARS = /^\+?[\d\s\-().]+$/u;
const COUNTRY_CODE_PATTERN = /^\+[1-9]\d{0,2}$/u;
const E164_MIN_DIGITS = 8;
const E164_MAX_DIGITS = 15;
const MX_LOCAL_LEGACY_LENGTH = 8;
const MX_NATIONAL_LENGTH = 10;

function stripFormatting(value: string): string {
  return value.replace(/[\s\-().]/gu, '');
}

function normalizeMexicoWithPrefix(digits: string): Read<string, PhoneErrorCode> {
  // digits includes leading '52'
  const rest = digits.slice(2);
  if (rest.length === MX_LOCAL_LEGACY_LENGTH) {
    return { ok: false, code: 'missing_area_code' };
  }
  if (rest.length === MX_NATIONAL_LENGTH + 1 && rest.startsWith('1')) {
    return { ok: true, value: `+52${rest.slice(1)}` };
  }
  if (rest.length === MX_NATIONAL_LENGTH) {
    return { ok: true, value: `+52${rest}` };
  }
  return { ok: false, code: 'invalid_length' };
}

function normalizeExplicitInternational(digits: string): Read<string, PhoneErrorCode> {
  if (digits === '' || digits.startsWith('0')) {
    return { ok: false, code: 'invalid_country_code' };
  }
  if (digits.startsWith('52')) {
    return normalizeMexicoWithPrefix(digits);
  }
  if (digits.length < E164_MIN_DIGITS || digits.length > E164_MAX_DIGITS) {
    return { ok: false, code: 'invalid_length' };
  }
  return { ok: true, value: `+${digits}` };
}

function normalizeBareDigits(
  digits: string,
  defaultCountryCode: string,
): Read<string, PhoneErrorCode> {
  const countryDigits = defaultCountryCode.slice(1);
  if (countryDigits === '52') {
    if (digits.length === MX_LOCAL_LEGACY_LENGTH) {
      return { ok: false, code: 'missing_area_code' };
    }
    if (digits.length === MX_NATIONAL_LENGTH) {
      return { ok: true, value: `+52${digits}` };
    }
    if (
      (digits.length === MX_NATIONAL_LENGTH + 2 && digits.startsWith('52')) ||
      (digits.length === MX_NATIONAL_LENGTH + 3 && digits.startsWith('521'))
    ) {
      return normalizeMexicoWithPrefix(digits);
    }
    return { ok: false, code: 'invalid_length' };
  }

  const combined = `${countryDigits}${digits}`;
  if (combined.length < E164_MIN_DIGITS || combined.length > E164_MAX_DIGITS) {
    return { ok: false, code: 'invalid_length' };
  }
  return { ok: true, value: `+${combined}` };
}

/**
 * Normalizes a phone string into canonical E.164 format (e.g. `+525512345678`, `+14155550199`).
 * - Bare 10 digits with default `+52` become `+52XXXXXXXXXX`.
 * - `+521XXXXXXXXXX` normalizes to `+52XXXXXXXXXX`.
 * - Legacy 8-digit Mexican local numbers without area code fail with `missing_area_code`.
 */
export function normalizePhoneE164(
  raw: string,
  defaultCountryCode = '+52',
): Read<string, PhoneErrorCode> {
  const trimmed = raw.trim();
  if (trimmed === '') return { ok: false, code: 'empty' };
  if (!COUNTRY_CODE_PATTERN.test(defaultCountryCode)) {
    return { ok: false, code: 'invalid_country_code' };
  }
  if (!ALLOWED_PHONE_CHARS.test(trimmed)) {
    return { ok: false, code: 'invalid_characters' };
  }

  const stripped = stripFormatting(trimmed);
  if (stripped.startsWith('+')) {
    const digits = stripped.slice(1);
    if (!/^\d+$/u.test(digits)) return { ok: false, code: 'invalid_characters' };
    return normalizeExplicitInternational(digits);
  }

  if (!/^\d+$/u.test(stripped)) return { ok: false, code: 'invalid_characters' };
  return normalizeBareDigits(stripped, defaultCountryCode);
}

/** Returns bare digits for `https://wa.me/<digits>` links from an E.164 phone string. */
export function toWhatsAppUrlDigits(e164: string): string {
  const normalized = normalizePhoneE164(e164);
  if (!normalized.ok) return '';
  return normalized.value.slice(1);
}

/**
 * Returns canonical WhatsApp/CRM matching keys for a phone number.
 * For Mexico (`+52XXXXXXXXXX`), emits both `52XXXXXXXXXX` and `521XXXXXXXXXX` so bot `wa_id`
 * values (`521...`) and CRM E.164 values (`+52...`) always match cleanly.
 */
export function phoneMatchKeys(e164: string): readonly string[] {
  const normalized = normalizePhoneE164(e164);
  if (!normalized.ok) return [];
  const digits = normalized.value.slice(1);
  if (digits.startsWith('52') && digits.length === MX_NATIONAL_LENGTH + 2) {
    const national = digits.slice(2);
    return [`52${national}`, `521${national}`];
  }
  return [digits];
}
