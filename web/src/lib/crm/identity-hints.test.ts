import { describe, expect, it } from 'vitest';
import { birthDateFromRfc, identityHints, rfcCheckDigitOk, rfcMatchesName } from './identity-hints';

const TODAY = '2026-12-13';

describe('identityHints', () => {
  it('reads birth date, gender and nationality from a CURP', () => {
    expect(identityHints({ curp: 'goma900215mdfrrn09', rfc: null }, TODAY)).toEqual({
      birth_date: '1990-02-15',
      gender: 'femenino',
      person_type: 'fisica',
      nationality: 'Mexicana',
      birth_country: 'México',
    });
  });

  it('reads the 2000s from a letter in the 17th position', () => {
    const hints = identityHints({ curp: 'GOMA050315HDFRRNA1', rfc: null }, TODAY);
    expect(hints.birth_date).toBe('2005-03-15');
    expect(hints.gender).toBe('masculino');
  });

  it('does not assume Mexican nationality for a person born abroad', () => {
    const hints = identityHints({ curp: 'GOMA900215HNEXRN09', rfc: null }, TODAY);
    expect(hints.nationality).toBeUndefined();
    expect(hints.birth_country).toBeUndefined();
  });

  it('takes the birth date of a person from the RFC when there is no CURP', () => {
    expect(identityHints({ curp: null, rfc: 'GAAE871115GZ5' }, TODAY)).toEqual({
      birth_date: '1987-11-15',
      person_type: 'fisica',
    });
  });

  it('knows a company from its 12-character RFC and reads its founding date', () => {
    expect(identityHints({ curp: null, rfc: 'ABC010203XY1' }, TODAY)).toEqual({
      person_type: 'moral',
      incorporation_date: '2001-02-03',
    });
  });

  it('offers the name as the fiscal name once there is an RFC', () => {
    const hints = identityHints(
      { curp: null, rfc: 'GAAE871115GZ5', name: 'Ernesto Garcia' },
      TODAY,
    );
    expect(hints.fiscal_name).toBe('Ernesto Garcia');
    expect(
      identityHints({ curp: null, rfc: null, name: 'Ernesto Garcia' }, TODAY).fiscal_name,
    ).toBeUndefined();
  });

  it('ignores impossible dates and text that is not a CURP or RFC', () => {
    expect(
      identityHints({ curp: 'GOMA900231MDFRRN09', rfc: 'xx' }, TODAY).birth_date,
    ).toBeUndefined();
    expect(identityHints({ curp: null, rfc: null }, TODAY)).toEqual({});
  });
});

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
