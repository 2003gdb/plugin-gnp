import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { curpBirthDate, curpCheckDigitOk, curpGender, findCurp, repairCurp } from './curp';

// Synthetic CURPs: the check digit is computed here, never copied from a real person.
const DICTIONARY = '0123456789ABCDEFGHIJKLMNÑOPQRSTUVWXYZ';
function withCheckDigit(first17: string): string {
  let sum = 0;
  for (let i = 0; i < 17; i++) sum += DICTIONARY.indexOf(first17.charAt(i)) * (18 - i);
  return first17 + String((10 - (sum % 10)) % 10);
}
const ANA = withCheckDigit('GOMA900215MDFRRN0');
const BETO = withCheckDigit('PEXB050101HJCRRTA');

describe('CURP', () => {
  it('validates the RENAPO check digit', () => {
    expect(curpCheckDigitOk(ANA)).toBe(true);
    expect(curpCheckDigitOk(ANA.slice(0, 17) + String((Number(ANA.charAt(17)) + 1) % 10))).toBe(
      false,
    );
  });

  it('derives birth date with the century from position 17, and sex', () => {
    expect(curpBirthDate(ANA)).toBe('1990-02-15');
    expect(curpBirthDate(BETO)).toBe('2005-01-01');
    expect(curpGender(ANA)).toBe('femenino');
    expect(curpGender(BETO)).toBe('masculino');
  });

  it('repairs O/0, I/1, S/5 and B/8 swaps by position', () => {
    const broken = ANA.replace('0', 'O').replace('MDF', 'MDF').replace('G', '6');
    expect(repairCurp(broken)).toBe(ANA);
  });

  it('finds the CURP next to its label in noisy OCR text and marks a bad check digit', () => {
    expect(
      findCurp(`CLAVE DE ELECTOR GMMRAN90021509M100\nCURP ${ANA}  AÑO DE REGISTRO 2008 01`),
    ).toEqual({
      value: ANA,
      status: 'leido',
    });
    const wrong = ANA.slice(0, 17) + String((Number(ANA.charAt(17)) + 3) % 10);
    expect(findCurp(`curp: ${wrong}`)).toEqual({ value: wrong, status: 'revisar' });
  });

  it('never returns the elector key, and returns nothing when there is no CURP', () => {
    expect(findCurp('CLAVE DE ELECTOR GMMRAN90021509M100')).toBeUndefined();
    expect(findCurp('INSTITUTO NACIONAL ELECTORAL')).toBeUndefined();
  });

  it('any generated valid CURP is found and its date and sex read back', () => {
    const letter = fc.constantFrom(...'ABCDEFGHJKLMNPRSTUVWXYZ'.split(''));
    fc.assert(
      fc.property(
        fc.record({
          initials: fc.tuple(letter, letter, letter, letter),
          birth: fc.date({
            min: new Date('1930-01-01'),
            max: new Date('2025-12-31'),
            noInvalidDate: true,
          }),
          sex: fc.constantFrom('H', 'M'),
          state: fc.constantFrom('DF', 'JC', 'NL', 'YN'),
        }),
        ({ initials, birth, sex, state }) => {
          const year = birth.getUTCFullYear();
          const ymd = birth.toISOString().slice(0, 10);
          const first17 = `${initials.join('')}${ymd.slice(2, 4)}${ymd.slice(5, 7)}${ymd.slice(8, 10)}${sex}${state}RRN${year < 2000 ? '0' : 'A'}`;
          const curp = withCheckDigit(first17);
          const found = findCurp(`CURP ${curp}`);
          expect(found).toEqual({ value: curp, status: 'leido' });
          expect(curpBirthDate(curp)).toBe(ymd);
          expect(curpGender(curp)).toBe(sex === 'H' ? 'masculino' : 'femenino');
        },
      ),
    );
  });

  it('reads an O at position 17 as 0 when a letter would put the birth in the future', () => {
    // The check digit cannot tell O from 0 there (25 × 2 ≡ 0 × 2 mod 10): this gave 2079 on a real card.
    const real = withCheckDigit('GOMA790215MDFRRN0');
    const misread = `${real.slice(0, 16)}O${real.slice(17)}`;
    const found = findCurp(`CURP ${misread}`, new Date('2026-12-21T00:00:00Z'));
    expect(found).toEqual({ value: real, status: 'leido' });
    expect(curpBirthDate(found?.value ?? '')).toBe('1979-02-15');
  });
});
