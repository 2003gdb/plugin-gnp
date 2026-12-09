import { describe, expect, it } from 'vitest';
import { findVin, vinCheckDigitOk } from './vin';

// The textbook check-digit example, not a real car.
const VIN = '1M8GDM9AXKP042788';

describe('vinCheckDigitOk', () => {
  it('accepts the right check digit and refuses a wrong one or a wrong shape', () => {
    expect(vinCheckDigitOk(VIN)).toBe(true);
    expect(vinCheckDigitOk(VIN.replace('X', '1'))).toBe(false);
    expect(vinCheckDigitOk(VIN.slice(1))).toBe(false);
    expect(vinCheckDigitOk(VIN.replace('M', 'O'))).toBe(false);
  });
});

describe('findVin', () => {
  it('repairs I, O and Q read by OCR (a VIN never holds them)', () => {
    for (const ocr of [VIN.replace('0', 'O'), VIN.replace('0', 'Q'), VIN.replace('1', 'I')])
      expect(findVin(`SERIE ${ocr}`)).toEqual({ value: VIN, status: 'leido' });
  });

  it('reads a VIN after its label or alone, and marks a failed check digit to review', () => {
    expect(findVin(`NIV: ${VIN}`)).toEqual({ value: VIN, status: 'leido' });
    expect(findVin(`MOTOR HECHO EN MEXICO ${VIN}`)).toEqual({ value: VIN, status: 'leido' });
    const wrong = VIN.replace('X', '1');
    expect(findVin(`VIN ${wrong}`)).toEqual({ value: wrong, status: 'revisar' });
  });

  it('finds nothing when there is no 17-character serial', () => {
    expect(findVin('PLACAS ABC-123-D')).toBeUndefined();
    expect(findVin('')).toBeUndefined();
  });
});
