import { describe, expect, it } from 'vitest';
import { ineRejection, ineSides } from './ine-side';
import { mrzCheckDigit } from './mrz';

// Synthetic text shaped like Tesseract output of an INE. No real person or document number.
const TODAY = new Date('2026-12-08T00:00:00Z');
const FRONT = `INSTITUTO NACIONAL ELECTORAL
MÉXICO CREDENCIAL PARA VOTAR
NOMBRE
GOMEZ
MORA
ANA SINTETICA
DOMICILIO
C ROSAS 123 INT 4B`;
const birth = '900215';
const BACK = `IDMEX1234567890<<0000000000000
${birth}${String(mrzCheckDigit(birth))}F3012315MEX<01<<12345<6
GOMEZ<MORA<<ANA<SINTETICA<<<<<<`;

describe('ineSides', () => {
  it('knows the front by its title', () => {
    expect(ineSides(FRONT, TODAY)).toEqual(['frente']);
  });

  it('knows a noisy front by its name and address labels', () => {
    expect(ineSides('NOMBRE\nPEREZ\nJUAN\nDOMICILIO\nAV REFORMA S/N', TODAY)).toEqual(['frente']);
  });

  it('knows the back by its machine-readable zone', () => {
    expect(ineSides(BACK, TODAY)).toEqual(['vuelta']);
  });

  it('knows the back when only the first zone line was read', () => {
    expect(ineSides('IDMEX1234567890<<0000000000000', TODAY)).toEqual(['vuelta']);
  });

  it('sees both sides when they come in one text', () => {
    expect(ineSides(`${FRONT}\n${BACK}`, TODAY)).toEqual(['frente', 'vuelta']);
  });

  it('turns away a photo that is not an INE or repeats a side already taken', () => {
    expect(ineRejection([], [])).toBe('No parece una INE. Toma la foto de nuevo.');
    expect(ineRejection(['frente'], [])).toBeUndefined();
    expect(ineRejection(['vuelta'], ['frente'])).toBeUndefined();
    expect(ineRejection(['frente'], ['frente'])).toBe('Ya tienes el frente.');
    expect(ineRejection(['frente', 'vuelta'], ['vuelta'])).toBe('Ya tienes la vuelta.');
  });

  it('is empty for text that is not an INE', () => {
    expect(ineSides('', TODAY)).toEqual([]);
    expect(ineSides('Póliza de seguro de auto\nNúmero 123\nVigencia 2026', TODAY)).toEqual([]);
    expect(ineSides('INSTITUTO NACIONAL ELECTORAL', TODAY)).toEqual([]);
  });
});
