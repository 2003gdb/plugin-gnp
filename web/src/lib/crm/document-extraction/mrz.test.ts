import { describe, expect, it } from 'vitest';
import { mrzCheckDigit, readMrz } from './mrz';

// Synthetic machine-readable zones: no real person or document number.
const TODAY = new Date('2026-12-08T00:00:00Z');

function back(birth: string, sex: string, names: string): string {
  return `IDMEX1234567890<<0000000000000\n${birth}${String(mrzCheckDigit(birth))}${sex}3012315MEX<01<<12345<6\n${names}`;
}

describe('mrzCheckDigit', () => {
  it('follows ICAO 9303 (weights 7-3-1, letters from 10, filler 0)', () => {
    expect(mrzCheckDigit('740812')).toBe(2);
    expect(mrzCheckDigit('L898902C3')).toBe(6);
    expect(mrzCheckDigit('L898902C<')).toBe(3);
  });
});

describe('readMrz', () => {
  it('reads birth date, sex and both surnames', () => {
    expect(readMrz(back('900215', 'F', 'GOMEZ<MORA<<ANA<SINTETICA<<<<<<'), TODAY)).toEqual({
      name: {
        last_name_1: { value: 'Gomez', status: 'leido' },
        last_name_2: { value: 'Mora', status: 'leido' },
        first_names: { value: 'Ana Sintetica', status: 'leido' },
      },
      birthDate: '1990-02-15',
      gender: 'femenino',
    });
  });

  it('puts a two-digit year in the past century when it would make the holder a minor', () => {
    expect(readMrz(back('260101', 'M', ''), TODAY).birthDate).toBe('1926-01-01');
    expect(readMrz(back('090101', 'M', ''), TODAY).birthDate).toBe('1909-01-01');
    expect(readMrz(back('050101', 'M', ''), TODAY).birthDate).toBe('2005-01-01');
  });

  it('reads a single surname to review, without a second one', () => {
    const { name } = readMrz(back('900215', 'M', 'GOMEZ<<ANA<<<<<<<<<<<<<<<<<<<<'), TODAY);
    expect(name).toEqual({
      last_name_1: { value: 'Gomez', status: 'revisar' },
      first_names: { value: 'Ana', status: 'leido' },
    });
  });

  it('tolerates OCR noise in the fillers (« for <<, stray spaces)', () => {
    const { name } = readMrz(back('900215', 'F', 'GOMEZ < MORA « ANA < SINTETICA <<<<<<'), TODAY);
    expect(name).toMatchObject({
      last_name_1: { value: 'Gomez' },
      last_name_2: { value: 'Mora' },
      first_names: { value: 'Ana Sintetica' },
    });
  });

  it('ignores a birth date whose check digit fails', () => {
    const digit = mrzCheckDigit('900215');
    const bad = back('900215', 'F', '').replace(
      `900215${String(digit)}`,
      `900215${String((digit + 1) % 10)}`,
    );
    expect(readMrz(bad, TODAY).birthDate).toBeUndefined();
  });

  it('reads the INE sex codes: H hombre, M mujer', () => {
    expect(readMrz(back('900215', 'H', ''), TODAY).gender).toBe('masculino');
    expect(readMrz(back('900215', 'M', ''), TODAY).gender).toBe('femenino');
  });

  it('reads lines with OCR marks around them (dashes, bars)', () => {
    const noisy = back('900215', 'H', 'GOMEZ<MORA<<ANA<SINTETICA<<<<<<')
      .split('\n')
      .map((line) => `— ${line}—`)
      .join('\n');
    expect(readMrz(noisy, TODAY)).toEqual({
      name: {
        last_name_1: { value: 'Gomez', status: 'leido' },
        last_name_2: { value: 'Mora', status: 'leido' },
        first_names: { value: 'Ana Sintetica', status: 'leido' },
      },
      birthDate: '1990-02-15',
      gender: 'masculino',
    });
  });
});
