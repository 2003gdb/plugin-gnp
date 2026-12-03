import { describe, expect, it } from 'vitest';
import { formatDay, formatPhone } from './format';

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
