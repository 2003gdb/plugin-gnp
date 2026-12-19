import { describe, expect, it } from 'vitest';
import { birthDateFromRfc, rfcCheckDigitOk, rfcMatchesName } from './identity-hints';

const TODAY = '2026-12-13';

// SAT's public sample RFC (Emma Gómez Díaz) and synthetic ones with a valid check digit.
describe('RFC checks', () => {
  it('accepts the SAT check digit and rejects a misread one', () => {
    expect(rfcCheckDigitOk('GODE561231GR8')).toBe(true);
    expect(rfcCheckDigitOk('mag041126gt8')).toBe(true);
    expect(rfcCheckDigitOk('GODE561231GR9')).toBe(false);
    expect(rfcCheckDigitOk('GODE561231')).toBe(false);
  });

  it('picks the century that makes an adult, and gives up when neither or both do', () => {
    expect(birthDateFromRfc('GODE561231GR8', TODAY)).toBe('1956-12-31');
    expect(birthDateFromRfc('GODE030101GR6', TODAY)).toBe('2003-01-01');
    expect(birthDateFromRfc('GODE150101GR3', TODAY)).toBeNull();
    expect(birthDateFromRfc('GODE990231GR8', TODAY)).toBeNull();
    expect(birthDateFromRfc('MAG041126GT8', TODAY)).toBeNull();
  });

  it('matches the RFC letters to the name, skipping particles and José or María', () => {
    const emma = { first_names: 'Emma', last_name_1: 'Gómez', last_name_2: 'Díaz' };
    expect(rfcMatchesName('GODE561231GR8', emma)).toBe(true);
    expect(rfcMatchesName('GODE561231GR8', { ...emma, first_names: 'María Emma' })).toBe(true);
    expect(rfcMatchesName('GODE561231GR8', { ...emma, last_name_1: 'de la Gómez' })).toBe(true);
    expect(rfcMatchesName('GOXE561231GR8', { ...emma, last_name_2: null })).toBe(true);
    expect(rfcMatchesName('GODE561231GR8', { ...emma, first_names: 'Juan' })).toBe(false);
    expect(rfcMatchesName('GODE561231GR8', { first_names: 'Emma' })).toBe(false);
  });
});
