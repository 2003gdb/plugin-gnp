import { describe, expect, it } from 'vitest';
import { redactCard } from './sensitive';

/** Generates a synthetic number of `length` digits starting with `prefix` that passes Luhn. */
function withLuhn(prefix: string, length: number, filler = 123456789): string {
  const body = (prefix + String(filler).padStart(length, '0')).slice(0, length - 1);
  for (let check = 0; check <= 9; check += 1) {
    const candidate = body + String(check);
    let sum = 0;
    for (let i = 0; i < candidate.length; i += 1) {
      let d = Number(candidate[candidate.length - 1 - i]);
      if (i % 2 === 1) {
        d *= 2;
        if (d > 9) d -= 9;
      }
      sum += d;
    }
    if (sum % 10 === 0) return candidate;
  }
  throw new Error('unreachable');
}

// Synthetic test numbers (Luhn-valid network test cards and synthetic policy numbers), never real ones.
describe('redactCard', () => {
  it('removes a card number and the expiry that follows it, keeping the rest of the note', () => {
    const { text, redacted } = redactCard('PAGO A 12 MESES CON BANCO 4111111111111111 09/28');
    expect(redacted).toBe(true);
    expect(text).toBe('PAGO A 12 MESES CON BANCO [tarjeta eliminada] [vencimiento eliminado]');
  });

  it('removes a CVV mention and a VIG expiry', () => {
    const { text } = redactCard('A 12 MESES BANCO 5555 5555 5555 4444 VIG 05/32 CVV DIGITAL');
    expect(text).toBe(
      'A 12 MESES BANCO [tarjeta eliminada] [vencimiento eliminado] [CVV eliminado]',
    );
  });

  it('redacts cards across Visa, Mastercard, Amex, Discover, Diners (16-19), JCB, UnionPay, Maestro and labelled Carnet', () => {
    const amex = withLuhn('37', 15, 5);
    const amexGrouped = `${amex.slice(0, 4)} ${amex.slice(4, 10)} ${amex.slice(10)}`;
    const cards = [
      withLuhn('4', 13, 1),
      withLuhn('4', 16, 2),
      withLuhn('4', 19, 3),
      withLuhn('52', 16, 4),
      withLuhn('2221', 16, 5),
      amex,
      amexGrouped,
      withLuhn('6011', 16, 6),
      withLuhn('65', 16, 7),
      withLuhn('300', 16, 8),
      withLuhn('36', 16, 9),
      withLuhn('3530', 16, 10),
      withLuhn('62', 19, 11),
      withLuhn('5018', 16, 12),
    ];
    for (const card of cards) {
      const out = redactCard(`PAGO ${card}`);
      expect(out).toEqual({ text: 'PAGO [tarjeta eliminada]', redacted: true });
    }
    const carnet = withLuhn('9064', 16, 13);
    expect(redactCard(`TARJETA CARNET ${carnet}`)).toEqual({
      text: 'TARJETA CARNET [tarjeta eliminada]',
      redacted: true,
    });
    expect(redactCard(`FOLIO ${carnet}`)).toEqual({ text: `FOLIO ${carnet}`, redacted: false });
  });

  it('preserves synthetic 14-digit Luhn-valid GNP policy numbers across prefixes', () => {
    const gnpPolicies = [
      withLuhn('0000', 14, 4123456),
      withLuhn('0401', 14, 9876543),
      withLuhn('3600', 14, 1112223),
      withLuhn('3800', 14, 4445556),
      withLuhn('4001', 14, 7778889),
      withLuhn('5100', 14, 1357924),
    ];
    for (const policy of gnpPolicies) {
      expect(redactCard(policy)).toEqual({ text: policy, redacted: false });
      const note = `RENOVACION POLIZA ${policy} PAGO CON TARJETA`;
      expect(redactCard(note)).toEqual({ text: note, redacted: false });
      const afterCardWord = `TARJETA PARA POLIZA ${policy}`;
      expect(redactCard(afterCardWord)).toEqual({ text: afterCardWord, redacted: false });
    }
  });

  it('keeps policy numbers, phones and dates that are not cards', () => {
    for (const note of ['POLIZA 1000000001', 'TEL 5512345678', 'Se domicilio el 29/04/2026']) {
      expect(redactCard(note)).toEqual({ text: note, redacted: false });
    }
  });

  it('keeps a long number that fails the Luhn check', () => {
    expect(redactCard('FOLIO 1234567890123456').redacted).toBe(false);
  });
});
