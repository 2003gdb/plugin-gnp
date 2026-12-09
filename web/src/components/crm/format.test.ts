import { describe, expect, it } from 'vitest';
import { contactPhone, daysUntil, formatDay, formatPhone } from './format';

describe('daysUntil', () => {
  it('counts calendar days in Mexico City time', () => {
    // 2026-12-02 23:30 in Mexico City is already the 3rd in UTC.
    const now = new Date('2026-12-03T05:30:00Z');
    expect(daysUntil('2026-12-02', now)).toBe(0);
    expect(daysUntil('2026-12-14', now)).toBe(12);
    expect(daysUntil('2026-12-01', now)).toBe(-1);
  });
});

describe('formatDay', () => {
  it('shows the same calendar day, without shifting it by time zone', () => {
    expect(formatDay('2026-12-01')).toMatch(/^1 dic/);
    expect(formatDay('2026-01-31')).toMatch(/^31 ene/);
  });
});

describe('formatPhone', () => {
  it('formats Mexican WhatsApp ids and E.164 numbers with or without the mobile 1', () => {
    expect(formatPhone('5215512345678')).toBe('+52 55 1234 5678');
    expect(formatPhone('525512345678')).toBe('+52 55 1234 5678');
    expect(formatPhone('+525599001122')).toBe('+52 55 9900 1122');
    expect(formatPhone('+5215599001122')).toBe('+52 55 9900 1122');
  });

  it('preserves international E.164 numbers and adds + to raw international digits', () => {
    expect(formatPhone('+14155550199')).toBe('+14155550199');
    expect(formatPhone('14155550199')).toBe('+14155550199');
  });

  it('says there is no phone when null, undefined, or empty', () => {
    expect(formatPhone(null)).toBe('Sin teléfono');
    expect(formatPhone(undefined)).toBe('Sin teléfono');
    expect(formatPhone('')).toBe('Sin teléfono');
    expect(formatPhone('   ')).toBe('Sin teléfono');
  });
});

describe('contactPhone', () => {
  it('prefers non-empty wa_id and falls back to saved contact phone', () => {
    expect(contactPhone({ wa_id: '525511112222', phone: '+525599001122' })).toBe('525511112222');
    expect(contactPhone({ wa_id: null, phone: '+525599001122' })).toBe('+525599001122');
    expect(contactPhone({ wa_id: '   ', phone: '+14155550199' })).toBe('+14155550199');
    expect(contactPhone({ wa_id: null, phone: null })).toBeNull();
    expect(contactPhone({ wa_id: null, phone: '' })).toBeNull();
    expect(contactPhone({ wa_id: null })).toBeNull();
  });
});
