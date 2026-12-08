import { describe, expect, it } from 'vitest';
import { normalizePhoneE164, phoneMatchKeys, toWhatsAppUrlDigits } from './phone.ts';

describe('normalizePhoneE164', () => {
  it('normalizes bare 10-digit Mexican numbers with default +52', () => {
    expect(normalizePhoneE164('5512345678')).toEqual({ ok: true, value: '+525512345678' });
    expect(normalizePhoneE164('(55) 1234-5678')).toEqual({ ok: true, value: '+525512345678' });
    expect(normalizePhoneE164('55.1234.5678')).toEqual({ ok: true, value: '+525512345678' });
  });

  it('normalizes explicit +52 and legacy +521 WhatsApp mobile numbers to +52XXXXXXXXXX', () => {
    expect(normalizePhoneE164('+52 55 1234 5678')).toEqual({ ok: true, value: '+525512345678' });
    expect(normalizePhoneE164('+52 1 55 1234 5678')).toEqual({ ok: true, value: '+525512345678' });
    expect(normalizePhoneE164('5215512345678')).toEqual({ ok: true, value: '+525512345678' });
    expect(normalizePhoneE164('525512345678')).toEqual({ ok: true, value: '+525512345678' });
  });

  it('normalizes explicit international E.164 numbers (+1, +34, etc.)', () => {
    expect(normalizePhoneE164('+1 (415) 555-0199')).toEqual({ ok: true, value: '+14155550199' });
    expect(normalizePhoneE164('+34 612 345 678')).toEqual({ ok: true, value: '+34612345678' });
    expect(normalizePhoneE164('415-555-0199', '+1')).toEqual({ ok: true, value: '+14155550199' });
  });

  it('explicitly rejects legacy 8-digit Mexican local numbers with missing_area_code', () => {
    expect(normalizePhoneE164('55443322')).toEqual({ ok: false, code: 'missing_area_code' });
    expect(normalizePhoneE164('5544-3322')).toEqual({ ok: false, code: 'missing_area_code' });
    expect(normalizePhoneE164('+52 5544 3322')).toEqual({ ok: false, code: 'missing_area_code' });
  });

  it('rejects empty, invalid characters, invalid country codes, and out-of-range lengths', () => {
    expect(normalizePhoneE164('   ')).toEqual({ ok: false, code: 'empty' });
    expect(normalizePhoneE164('55-1234-ABCD')).toEqual({ ok: false, code: 'invalid_characters' });
    expect(normalizePhoneE164('55+12345678')).toEqual({ ok: false, code: 'invalid_characters' });
    expect(normalizePhoneE164('+0123456789')).toEqual({
      ok: false,
      code: 'invalid_country_code',
    });
    expect(normalizePhoneE164('5512345678', '52')).toEqual({
      ok: false,
      code: 'invalid_country_code',
    });
    expect(normalizePhoneE164('+1 12345')).toEqual({ ok: false, code: 'invalid_length' });
    expect(normalizePhoneE164('+1234567890123456')).toEqual({ ok: false, code: 'invalid_length' });
  });
});

describe('toWhatsAppUrlDigits and phoneMatchKeys', () => {
  it('returns bare wa.me digits and dual 52/521 match keys for MX numbers', () => {
    expect(toWhatsAppUrlDigits('+525512345678')).toBe('525512345678');
    expect(toWhatsAppUrlDigits('+14155550199')).toBe('14155550199');
    expect(toWhatsAppUrlDigits('invalid')).toBe('');

    const crmKeys = phoneMatchKeys('+525512345678');
    const waIdKeys = phoneMatchKeys('5215512345678');
    expect(crmKeys).toEqual(['525512345678', '5215512345678']);
    expect(waIdKeys).toEqual(['525512345678', '5215512345678']);

    expect(phoneMatchKeys('+14155550199')).toEqual(['14155550199']);
    expect(phoneMatchKeys('+34612345678')).toEqual(['34612345678']);
    expect(phoneMatchKeys('55443322')).toEqual([]);
  });
});
