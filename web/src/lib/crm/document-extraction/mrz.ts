// The machine-readable zone on the back of the INE (three lines, ICAO 9303 TD1 layout): line 2 has
// birth date with its check digit and sex, line 3 the names. Line 1 holds document numbers: ignored.
import { isoDate, titleCase } from './text';
import { read, type PersonField, type ReadFields } from './types';

export interface MrzRead {
  readonly name: ReadFields<PersonField>;
  readonly birthDate?: string;
  readonly gender?: 'femenino' | 'masculino' | 'X';
}

const WEIGHTS = [7, 3, 1];
const ADULT_AGE = 18;

function charValue(c: string): number {
  if (c === '<') return 0;
  if (/\d/u.test(c)) return Number(c);
  return c.charCodeAt(0) - 55;
}

/** ICAO 9303 check digit: weights 7-3-1, sum modulo 10. */
export function mrzCheckDigit(field: string): number {
  let sum = 0;
  for (let i = 0; i < field.length; i++) sum += charValue(field.charAt(i)) * (WEIGHTS[i % 3] ?? 0);
  return sum % 10;
}

/** Spaces dropped; OCR marks around the zone (—, |, quotes) cut from both ends. */
const clean = (line: string): string =>
  line
    .toUpperCase()
    .replace(/«/gu, '<<')
    .replace(/\s/gu, '')
    .replace(/^[^A-Z0-9<]+|[^A-Z0-9<]+$/gu, '');

// The INE writes sex as on its front and in the CURP: H hombre, M mujer (not ICAO's M male).
const MRZ_GENDER: Readonly<Record<string, 'femenino' | 'masculino' | 'X'>> = {
  H: 'masculino',
  M: 'femenino',
  F: 'femenino',
  X: 'X',
  '<': 'X',
};

function birthLine(all: readonly string[], today: Date): Pick<MrzRead, 'birthDate' | 'gender'> {
  const m = all
    .map((line) => /(\d{6})(\d)([HMFX<])\d{6}\dMEX/u.exec(line))
    .find((match) => match !== null);
  const ymd = m?.[1];
  if (m === undefined || ymd === undefined || mrzCheckDigit(ymd) !== Number(m[2])) return {};
  const yy = Number(ymd.slice(0, 2));
  // INE holders are adults: a 2000s year that would make them under 18 belongs to the 1900s.
  const year = 2000 + yy > today.getUTCFullYear() - ADULT_AGE ? 1900 + yy : 2000 + yy;
  const birthDate = isoDate(year, Number(ymd.slice(2, 4)), Number(ymd.slice(4, 6)));
  const gender = MRZ_GENDER[m[3] ?? ''];
  return {
    ...(birthDate === undefined ? {} : { birthDate }),
    ...(gender === undefined ? {} : { gender }),
  };
}

function nameLine(all: readonly string[]): ReadFields<PersonField> {
  const line = all.find((l) => /^[A-Z]+(<[A-Z]+)*<<[A-Z]+(<[A-Z]+)*<*$/u.test(l));
  if (line === undefined) return {};
  const [surnames = '', given = ''] = line.split('<<');
  const parts = surnames.split('<');
  const clear = parts.length === 2;
  const last1 = parts.length > 1 ? parts.slice(0, -1).join(' ') : (parts[0] ?? '');
  const out: ReadFields<PersonField> = {
    last_name_1: read(titleCase(last1), clear),
    first_names: read(titleCase(given.replace(/<+/gu, ' ')), true),
  };
  const last2 = parts.length > 1 ? parts.at(-1) : undefined;
  return last2 === undefined ? out : { ...out, last_name_2: read(titleCase(last2), clear) };
}

export function readMrz(text: string, today: Date): MrzRead {
  const all = text
    .split(/\r?\n/u)
    .map(clean)
    .filter((l) => l.length >= 20);
  return { name: nameLine(all), ...birthLine(all, today) };
}
