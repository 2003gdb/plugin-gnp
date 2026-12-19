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

  it('skips particles inside compound given names (José de Jesús, María del Rocío, María de los Ángeles)', () => {
    expect(
      rfcMatchesName('RAGJ6306156W5', {
        first_names: 'JOSE DE JESUS',
        last_name_1: 'RAMIREZ',
        last_name_2: 'GARCIA',
      }),
    ).toBe(true);
    expect(
      rfcMatchesName('VASC610721CL6', {
        first_names: 'MA DEL CARMEN PILAR',
        last_name_1: 'VAZQUEZ',
        last_name_2: 'SANCHEZ',
      }),
    ).toBe(true);
    expect(
      rfcMatchesName('QUHR7406265B5', {
        first_names: 'MARIA DEL ROCIO',
        last_name_1: 'QUIROZ',
        last_name_2: 'HURTADO',
      }),
    ).toBe(true);
    expect(
      rfcMatchesName('MUVA850311PS1', {
        first_names: 'MARIA DE LOS ANGELES',
        last_name_1: 'MUÑOZ',
        last_name_2: 'VALENCIA',
      }),
    ).toBe(true);
    // Single given name "José" or "María" keeps its own initial, and particles alone never match.
    expect(
      rfcMatchesName('RAGJ6306156W5', {
        first_names: 'JOSE',
        last_name_1: 'RAMIREZ',
        last_name_2: 'GARCIA',
      }),
    ).toBe(true);
    expect(
      rfcMatchesName('RAGJ6306156W5', {
        first_names: 'DE LA',
        last_name_1: 'RAMIREZ',
        last_name_2: 'GARCIA',
      }),
    ).toBe(false);
  });
});
