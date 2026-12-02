import { describe, expect, it } from 'vitest';
import { redactCard } from './sensitive';

// Synthetic test numbers (Luhn-valid network test cards), never real ones.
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

  it('keeps policy numbers, phones and dates that are not cards', () => {
    for (const note of ['POLIZA 1000000001', 'TEL 5512345678', 'Se domicilio el 29/04/2026']) {
      expect(redactCard(note)).toEqual({ text: note, redacted: false });
    }
  });

  it('keeps a long number that fails the Luhn check', () => {
    expect(redactCard('FOLIO 1234567890123456').redacted).toBe(false);
  });
});
