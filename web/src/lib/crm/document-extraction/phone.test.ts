import { describe, expect, it } from 'vitest';
import { phoneKey } from '../attention-reasons';
import { toE164 } from './phone';

describe('toE164', () => {
  it('stores a Mexican number with +52, however the agent writes it', () => {
    for (const typed of ['55 1234 5678', '(55) 1234-5678', '1 55 1234 5678', '52 55 1234 5678'])
      expect(toE164('+52', typed)).toEqual({ ok: true, e164: '+525512345678' });
  });

  it('accepts other countries within E.164 length', () => {
    expect(toE164('1', '(415) 555-0100')).toEqual({ ok: true, e164: '+14155550100' });
    expect(toE164('+34', '612 345 678')).toEqual({ ok: true, e164: '+34612345678' });
  });

  it.each([
    ['+52 1 33 1234 5678', '+523312345678'],
    ['521 33 1234 5678', '+523312345678'],
    ['+52 33 1234 5678', '+523312345678'],
    ['0052 33 1234 5678', '+523312345678'],
    ['044 33 1234 5678', '+523312345678'],
    ['045 33 1234 5678', '+523312345678'],
  ])('Mexico with a 52, an old mobile 1 or 044/045: %s', (typed, e164) => {
    expect(toE164('52', typed)).toEqual({ ok: true, e164 });
  });

  it('a number typed with + or 00 keeps its own country code', () => {
    expect(toE164('34', '+34 612 345 678')).toEqual({ ok: true, e164: '+34612345678' });
    expect(toE164('1', '+1 415 555 0100')).toEqual({ ok: true, e164: '+14155550100' });
    expect(toE164('52', '0034 612 345 678')).toEqual({ ok: true, e164: '+34612345678' });
    expect(toE164('', '+1 415 555 0100')).toEqual({ ok: true, e164: '+14155550100' });
  });

  it('refuses an extension instead of guessing where the number ends', () => {
    expect(toE164('52', '55 1234 5678 ext. 123')).toEqual({
      ok: false,
      error: 'En México son 10 dígitos.',
    });
  });

  it('refuses an empty, short or long number with a plain message', () => {
    expect(toE164('52', '')).toEqual({ ok: false, error: 'Escribe el teléfono del cliente.' });
    expect(toE164('52', '5512')).toMatchObject({ ok: false });
    expect(toE164('1', '1234567890123456')).toMatchObject({ ok: false });
    expect(toE164('', '5512345678')).toMatchObject({ ok: false });
  });

  it('matches the CRM phone key used to find WhatsApp clients', () => {
    const result = toE164('52', '5512345678');
    expect(result.ok && phoneKey(result.e164)).toBe('525512345678');
  });
});
