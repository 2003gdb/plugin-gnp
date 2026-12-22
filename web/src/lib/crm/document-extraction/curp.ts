// The CURP anchors the INE: a fixed 18-character shape with a check digit (RENAPO), from which birth
// date, sex and the first 10 characters of the RFC follow without trusting the rest of the photo.
import { CURP_SHAPE, fold, isoDate } from './text';
import { read, type ReadValue } from './types';

const DICTIONARY = '0123456789ABCDEFGHIJKLMNÑOPQRSTUVWXYZ';
// The elector key is also 18 characters (6 letters, 8 digits, sex, 3 digits). It is never a CURP.
const ELECTOR_KEY = /^[A-Z]{6}\d{8}[HM]\d{3}$/u;
const STATES = new Set(
  'AS BC BS CC CL CM CS CH DF DG GT GR HG JC MC MN MS NT NL OC PL QT QR SP SL SR TC TS TL VZ YN ZS NE'.split(
    ' ',
  ),
);
// Which kind of character each position holds: L letter, D digit, A either.
const KINDS = 'LLLLDDDDDDLLLLLLAD';
const AS_DIGIT: Readonly<Record<string, string>> = {
  O: '0',
  Q: '0',
  D: '0',
  I: '1',
  L: '1',
  Z: '2',
  S: '5',
  G: '6',
  T: '7',
  B: '8',
};
const AS_LETTER: Readonly<Record<string, string>> = {
  '0': 'O',
  '1': 'I',
  '2': 'Z',
  '5': 'S',
  '6': 'G',
  '8': 'B',
};

/** Fixes the usual OCR swaps (O↔0, I↔1, S↔5, B↔8…) by what each position must hold. */
export function repairCurp(raw: string): string {
  return Array.from({ length: raw.length }, (_, i) => raw.charAt(i).toUpperCase())
    .map((c, i) => {
      const kind = KINDS[i];
      if (kind === 'D') return AS_DIGIT[c] ?? c;
      if (kind === 'L') return AS_LETTER[c] ?? c;
      return c;
    })
    .join('');
}

export function curpCheckDigitOk(curp: string): boolean {
  if (curp.length !== 18) return false;
  let sum = 0;
  for (let i = 0; i < 17; i++) {
    const value = DICTIONARY.indexOf(curp.charAt(i));
    if (value < 0) return false;
    sum += value * (18 - i);
  }
  return String((10 - (sum % 10)) % 10) === curp.charAt(17);
}

/** Birth date from positions 5–10; position 17 says the century (digit 1900s, letter 2000s). */
export function curpBirthDate(curp: string): string | undefined {
  const yy = Number(curp.slice(4, 6));
  const century = /\d/u.test(curp.charAt(16)) ? 1900 : 2000;
  return isoDate(century + yy, Number(curp.slice(6, 8)), Number(curp.slice(8, 10)));
}

/** The CURP uses H (hombre) and M (mujer); X means not stated. */
export function curpGender(curp: string): 'femenino' | 'masculino' | undefined {
  const sex = curp.charAt(10);
  if (sex === 'H') return 'masculino';
  if (sex === 'M') return 'femenino';
  return undefined;
}

function plausible(curp: string): boolean {
  return (
    CURP_SHAPE.test(curp) && STATES.has(curp.slice(11, 13)) && curpBirthDate(curp) !== undefined
  );
}

function candidates(text: string): string[] {
  const folded = fold(text);
  const near = [...folded.matchAll(/CURP\s*[:.]?\s*([A-Z0-9 ]{18,24})/gu)].map((m) =>
    (m[1] ?? '').replace(/\s/gu, '').slice(0, 18),
  );
  const loose = folded.match(/\b[A-Z0-9]{18}\b/gu) ?? [];
  return [...near, ...loose].filter((raw) => !ELECTOR_KEY.test(raw));
}

/**
 * Position 17 is a digit for births before 2000 and a letter after. A letter that puts the birth in
 * the future is a misread digit (O for 0 gave 2079): the check digit cannot tell O from 0 there.
 */
function fixCentury(curp: string, today: Date): string {
  const digit = AS_DIGIT[curp.charAt(16)];
  const birth = curpBirthDate(curp);
  if (digit === undefined || birth === undefined || birth <= today.toISOString().slice(0, 10))
    return curp;
  return `${curp.slice(0, 16)}${digit}${curp.slice(17)}`;
}

/** The first plausible CURP in the text; `revisar` when its check digit does not match. */
export function findCurp(text: string, today: Date = new Date()): ReadValue | undefined {
  for (const raw of candidates(text)) {
    const curp = fixCentury(repairCurp(raw), today);
    if (plausible(curp)) return read(curp, curpCheckDigitOk(curp));
  }
  return undefined;
}
