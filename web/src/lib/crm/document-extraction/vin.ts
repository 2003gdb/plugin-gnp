// Vehicle serial number (VIN / NIV): 17 characters without I, O or Q. North American VINs (most cars
// sold in Mexico) carry a check digit in position 9; one that matches reads as `leido`.
import { read, type ReadValue } from './types';

const VALUES: Readonly<Record<string, number>> = {
  A: 1,
  B: 2,
  C: 3,
  D: 4,
  E: 5,
  F: 6,
  G: 7,
  H: 8,
  J: 1,
  K: 2,
  L: 3,
  M: 4,
  N: 5,
  P: 7,
  R: 9,
  S: 2,
  T: 3,
  U: 4,
  V: 5,
  W: 6,
  X: 7,
  Y: 8,
  Z: 9,
};
const WEIGHTS = [8, 7, 6, 5, 4, 3, 2, 10, 0, 9, 8, 7, 6, 5, 4, 3, 2];
const SHAPE = /^[A-HJ-NPR-Z0-9]{17}$/u;

const value = (c: string): number => (/\d/u.test(c) ? Number(c) : (VALUES[c] ?? 0));

export function vinCheckDigitOk(vin: string): boolean {
  if (!SHAPE.test(vin)) return false;
  let sum = 0;
  for (let i = 0; i < vin.length; i++) sum += value(vin.charAt(i)) * (WEIGHTS[i] ?? 0);
  const check = sum % 11;
  return vin.charAt(8) === (check === 10 ? 'X' : String(check));
}

/** A VIN can never hold I, O or Q: OCR's I/O/Q are 1/0/0. */
const repair = (raw: string): string => raw.replace(/[OQ]/gu, '0').replace(/I/gu, '1');

/** The VIN after "serie", "VIN" or "NIV", else any 17-character token with letters and digits. */
export function findVin(text: string): ReadValue | undefined {
  const near = /(?:SERIE|\bVIN\b|\bNIV\b)[^A-Z0-9]{0,15}([A-Z0-9]{17})\b/u.exec(text)?.[1];
  const loose = text.match(/\b(?=[A-Z0-9]*\d)(?=[A-Z0-9]*[A-Z])[A-Z0-9]{17}\b/gu) ?? [];
  for (const raw of near === undefined ? loose : [near, ...loose]) {
    const vin = repair(raw);
    if (SHAPE.test(vin)) return read(vin, vinCheckDigitOk(vin));
  }
  return undefined;
}
