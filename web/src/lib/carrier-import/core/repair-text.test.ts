import { describe, expect, it } from 'vitest';
import { repairLostLetters } from './repair-text.ts';

describe('repairLostLetters', () => {
  it('rebuilds accents and Ñ when only one known word fits', () => {
    expect(repairLostLetters('MAR�A DE LOURDES P�REZ ZUNIGA')).toBe(
      'MARÍA DE LOURDES PÉREZ ZUNIGA',
    );
    expect(repairLostLetters('PROLONGACI�N DESIDERIO PE�A')).toBe(
      'PROLONGACIÓN DESIDERIO PEÑA',
    );
    expect(repairLostLetters('N��EZ')).toBe('NÚÑEZ');
  });

  it('keeps the case of mixed-case words', () => {
    expect(repairLostLetters('Mar�a P�rez')).toBe('María Pérez');
  });

  it('leaves words no known word fits as they came', () => {
    expect(repairLostLetters('XYZ�Q')).toBe('XYZ�Q');
    // The lost letter of a known word must be accented: Z is not, so nothing fits.
    expect(repairLostLetters('QUIR��')).toBe('QUIR��');
  });

  it('does not touch text without lost letters', () => {
    expect(repairLostLetters('JUAN PEREZ')).toBe('JUAN PEREZ');
  });
});
