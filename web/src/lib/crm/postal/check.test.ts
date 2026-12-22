import { describe, expect, it } from 'vitest';
import { read } from '../document-extraction/types';
import { checkAddress, sameName, type PostalFile } from './check';

// Synthetic entries in the catalog's shape: postal code → [municipality, ...colonies].
const FILE: PostalFile = {
  '06000': ['Cuauhtémoc', 'Centro (Área 1)'],
  '55000': ['Ecatepec de Morelos', 'Jardines de Morelos', 'Ciudad Azteca'],
};

describe('checkAddress', () => {
  it('confirms the address and takes the catalog spelling when the colony fits the code', () => {
    const out = checkAddress(
      {
        postal_code: read('55000', true),
        colony: read('Jardines De Morelo5', false),
        municipality: read('Len Ecatepecde Morelos', false),
      },
      FILE,
    );
    expect(out).toMatchObject({
      postal_code: read('55000', true),
      colony: read('Jardines de Morelos', true),
      municipality: read('Ecatepec de Morelos', true),
    });
  });

  it('drops the catalog area note and fills the municipality from the code', () => {
    const out = checkAddress(
      { postal_code: read('06000', true), colony: read('Centro', true) },
      FILE,
    );
    expect(out.colony).toEqual(read('Centro', true));
    expect(out.municipality).toEqual(read('Cuauhtémoc', true));
  });

  it('sends everything to review when neither colony nor municipality fits the code', () => {
    const out = checkAddress(
      {
        postal_code: read('55000', true),
        colony: read('Roma Norte', true),
        municipality: read('Cuauhtemoc', true),
      },
      FILE,
    );
    expect(out).toMatchObject({
      postal_code: read('55000', false),
      colony: read('Roma Norte', false),
      municipality: read('Cuauhtemoc', false),
    });
  });

  it('marks a postal code the catalog does not have and leaves other fields alone', () => {
    const fields = { postal_code: read('99999', true), street: read('Calle Uno', true) };
    expect(checkAddress(fields, FILE)).toEqual({ ...fields, postal_code: read('99999', false) });
    expect(checkAddress({ street: read('Calle Uno', true) }, FILE)).toEqual({
      street: read('Calle Uno', true),
    });
  });

  it('keeps a lone code as read but does not confirm what it fills in', () => {
    const out = checkAddress({ postal_code: read('06000', true) }, FILE);
    expect(out).toMatchObject({
      postal_code: read('06000', true),
      municipality: read('Cuauhtémoc', false),
      colony: read('Centro', false),
    });
  });
});

describe('sameName', () => {
  it('tolerates OCR noise but not a different name', () => {
    expect(sameName('ECATEPECDE MORELOS', 'Ecatepec de Morelos')).toBe(true);
    expect(sameName('Ciudad Azteca 1ra Secc', 'Ciudad Azteca')).toBe(true);
    expect(sameName('Roma', 'Centro (Área 1)')).toBe(false);
    expect(sameName('', 'Centro')).toBe(false);
  });
});
