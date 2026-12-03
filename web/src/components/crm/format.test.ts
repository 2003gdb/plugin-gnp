import { describe, expect, it } from 'vitest';
import { daysUntil, formatDay, formatPhone } from './format';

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
  it('formats Mexican WhatsApp ids with or without the mobile 1', () => {
    expect(formatPhone('5215512345678')).toBe('+52 55 1234 5678');
    expect(formatPhone('525512345678')).toBe('+52 55 1234 5678');
  });

  it('says there is no phone for a contact imported without one', () => {
    expect(formatPhone(null)).toBe('Sin teléfono');
  });
});
