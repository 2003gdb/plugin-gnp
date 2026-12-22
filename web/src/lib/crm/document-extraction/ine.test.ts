import { describe, expect, it } from 'vitest';
import { readIne } from './ine';
import { mrzCheckDigit, readMrz } from './mrz';

// Synthetic text shaped like Tesseract output of an INE. No real person or document number.
const DICTIONARY = '0123456789ABCDEFGHIJKLMNÑOPQRSTUVWXYZ';
function withCheckDigit(first17: string): string {
  let sum = 0;
  for (let i = 0; i < 17; i++) sum += DICTIONARY.indexOf(first17.charAt(i)) * (18 - i);
  return first17 + String((10 - (sum % 10)) % 10);
}
const CURP = withCheckDigit('GOMA900215MDFRRN0');
const ELECTOR_KEY = 'GMMRAN90021509M100';
const TODAY = new Date('2026-12-08T00:00:00Z');

const FRONT = `INSTITUTO NACIONAL ELECTORAL
MÉXICO CREDENCIAL PARA VOTAR
NOMBRE
GOMEZ
MORA
ANA LUISA
DOMICILIO
C ROSAS 123 INT 4B
COL CENTRO 06000
CUAUHTEMOC, CDMX.
CLAVE DE ELECTOR ${ELECTOR_KEY}
CURP ${CURP} AÑO DE REGISTRO 2008 01
FECHA DE NACIMIENTO 15/02/1990 SECCIÓN 1234
VIGENCIA 2020 - 2030
SEXO M`;

const birth = '900215';
const BACK = `IDMEX1234567890<<0000000000000
${birth}${String(mrzCheckDigit(birth))}F3012315MEX<01<<12345<6
GOMEZ<MORA<<ANA<LUISA<<<<<<`;

describe('readIne', () => {
  it('reads name, address, CURP, birth date and sex from the front, all confirmed', () => {
    const read = readIne(FRONT, TODAY);
    expect(read).toMatchObject({
      last_name_1: { value: 'Gomez', status: 'leido' },
      last_name_2: { value: 'Mora', status: 'leido' },
      first_names: { value: 'Ana Luisa', status: 'leido' },
      street: { value: 'C Rosas', status: 'leido' },
      ext_number: { value: '123', status: 'leido' },
      int_number: { value: '4B', status: 'leido' },
      colony: { value: 'Centro', status: 'leido' },
      postal_code: { value: '06000', status: 'leido' },
      municipality: { value: 'Cuauhtemoc', status: 'leido' },
      state: { value: 'Ciudad de México', status: 'leido' },
      country: { value: 'México', status: 'leido' },
      curp: { value: CURP, status: 'leido' },
      birth_date: { value: '1990-02-15', status: 'leido' },
      gender: { value: 'femenino', status: 'leido' },
      rfc: { value: 'GOMA900215', status: 'revisar' },
    });
  });

  it('keeps labels printed beside the name out of it (sex, birth date)', () => {
    const side = FRONT.replace(
      'NOMBRE\nGOMEZ\nMORA',
      'NOMBRE SEXO M\nGOMEZ FECHA DE NACIMIENTO\nMORA 15/02/1990',
    );
    expect(readIne(side, TODAY)).toMatchObject({
      last_name_1: { value: 'Gomez' },
      last_name_2: { value: 'Mora' },
      first_names: { value: 'Ana Luisa' },
    });
  });

  it('skips a side label on its own line between the name lines (age, sex)', () => {
    for (const side of ['EDAD 35', 'SEXO M', 'FECHA DE NACIMIENTO'])
      expect(
        readIne(FRONT.replace('NOMBRE\nGOMEZ\nMORA', `NOMBRE\nGOMEZ\n${side}\nMORA`), TODAY),
      ).toMatchObject({
        last_name_1: { value: 'Gomez', status: 'leido' },
        last_name_2: { value: 'Mora', status: 'leido' },
        first_names: { value: 'Ana Luisa', status: 'leido' },
      });
  });

  it('never reads out the elector key, CIC/OCR numbers, section or validity', () => {
    const values = Object.values(readIne(`${FRONT}\n${BACK}`, TODAY)).map((v) => v.value);
    for (const secret of [ELECTOR_KEY, '1234567890', '1234', '2030'])
      expect(values.some((v) => v.includes(secret))).toBe(false);
  });

  it('reads the back alone from its machine-readable zone', () => {
    const read = readIne(BACK, TODAY);
    expect(read).toMatchObject({
      last_name_1: { value: 'Gomez', status: 'leido' },
      last_name_2: { value: 'Mora', status: 'leido' },
      first_names: { value: 'Ana Luisa', status: 'leido' },
      gender: { value: 'femenino', status: 'revisar' },
      birth_date: { value: '1990-02-15', status: 'revisar' },
    });
    expect(read.curp).toBeUndefined();
  });

  it('leaves an explicit unspecified reading pending even alongside a binary document reading', () => {
    const xCurp = withCheckDigit('GOMA900215XDFRRN0');
    for (const text of [
      'SEXO X',
      FRONT.replace('SEXO M', 'SEXO X'),
      FRONT.replace(CURP, xCurp),
      FRONT + '\n' + BACK.replace('F3012315MEX', '<3012315MEX'),
    ])
      expect(readIne(text, TODAY).gender).toEqual({ value: 'X', status: 'revisar' });
  });

  it('marks a front name that disagrees with the back to review', () => {
    const read = readIne(`${FRONT.replace('ANA LUISA', 'ANA LUlSA')}\n${BACK}`, TODAY);
    expect(read.first_names).toEqual({ value: 'Ana Lulsa', status: 'revisar' });
    expect(read.last_name_1?.status).toBe('leido');
  });

  it('leaves to review a front-only first name the civil registry never saw (OCR misread)', () => {
    const misread = readIne(FRONT.replace('ANA LUISA', 'ANA LUlSA'), TODAY);
    expect(misread.first_names).toEqual({ value: 'Ana Lulsa', status: 'revisar' });
    expect(readIne(FRONT.replace('ANA LUISA', 'MARIA DE LA LUZ'), TODAY).first_names).toEqual({
      value: 'Maria de la Luz',
      status: 'leido',
    });
  });

  it('ignores a machine-readable birth date whose check digit fails', () => {
    const bad = BACK.replace(
      `${birth}${String(mrzCheckDigit(birth))}`,
      `${birth}${String((mrzCheckDigit(birth) + 1) % 10)}`,
    );
    expect(readMrz(bad, TODAY).birthDate).toBeUndefined();
  });

  it('keeps going with a partial, noisy photo and leaves unread fields out', () => {
    const read = readIne('NOMBRE\nPEREZ\nJUAN\nDOMICILIO\nAV REFORMA S/N\n', TODAY);
    expect(read.last_name_1).toEqual({ value: 'Perez', status: 'revisar' });
    expect(read.first_names).toEqual({ value: 'Juan', status: 'revisar' });
    expect(read.ext_number).toEqual({ value: 'S/N', status: 'leido' });
    expect(read.birth_date).toBeUndefined();
    expect(read.curp).toBeUndefined();
    expect(readIne('', TODAY)).toEqual({});
  });

  it('cuts commas, apostrophes and stray marks from the name and leaves it to review', () => {
    const noisy = FRONT.replace('GOMEZ\nMORA\nANA LUISA', "GOMEZ ,'\nMORA,\nANA LUISA SN");
    expect(readIne(noisy, TODAY)).toMatchObject({
      last_name_1: { value: 'Gomez', status: 'revisar' },
      last_name_2: { value: 'Mora', status: 'revisar' },
      first_names: { value: 'Ana Luisa', status: 'revisar' },
    });
    // The back's machine-readable zone confirms the cleaned name.
    expect(readIne(`${noisy}\n${BACK}`, TODAY).first_names).toEqual({
      value: 'Ana Luisa',
      status: 'leido',
    });
  });

  it('never proposes a birth date in the future or of a minor', () => {
    const misread = `${CURP.slice(0, 16)}O${CURP.slice(17)}`;
    expect(readIne(FRONT.replace(CURP, misread), TODAY).birth_date?.value).toBe('1990-02-15');
    const minor = 'NOMBRE\nPEREZ\nJUAN\nFECHA DE NACIMIENTO 01/01/2015';
    expect(readIne(minor, TODAY).birth_date).toBeUndefined();
  });

  it('checks the CURP against the printed birth date even with the name between them', () => {
    const layout = FRONT.replace('FECHA DE NACIMIENTO 15/02/1990 ', '').replace(
      'NOMBRE\nGOMEZ',
      'NOMBRE FECHA DE NACIMIENTO\nGOMEZ 15/03/1990',
    );
    expect(readIne(layout, TODAY).birth_date).toEqual({ value: '1990-02-15', status: 'revisar' });
  });

  it('reads the address when OCR noise sits on the label line and after the postal code', () => {
    const noisy = FRONT.replace('DOMICILIO', 'LA DOMICILIO: E U')
      .replace('COL CENTRO 06000', 'ME UN COLCENTRO 06000 Er')
      .replace('CUAUHTEMOC, CDMX.', 'CUAUHTEMOC, CDMX. o');
    expect(readIne(noisy, TODAY)).toMatchObject({
      street: { value: 'C Rosas', status: 'leido' },
      colony: { value: 'Centro', status: 'leido' },
      postal_code: { value: '06000', status: 'leido' },
      municipality: { value: 'Cuauhtemoc', status: 'leido' },
      state: { value: 'Ciudad de México', status: 'leido' },
    });
    const stray = readIne(noisy.replace('CUAUHTEMOC,', 'NE CUAUHTEMOC,'), TODAY);
    expect(stray.municipality).toEqual({ value: 'Cuauhtemoc', status: 'revisar' });
  });
});
