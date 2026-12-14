import { describe, expect, it } from 'vitest';
import { isScientificNotation } from '../../core/values.ts';
import {
  parseGnpFolio,
  parseGnpPolicyNumber,
  parseOptionalGnpRenewalPolicy,
} from './ids.ts';

/** Synthetic 14-digit Luhn-valid numbers (never real policies). */
const LUHN_VALID_14_VISA_PREFIX = '40000000000002';
const LUHN_VALID_14_LEADING_ZERO = '00380000000006';

describe('GNP policy number and folio parsers', () => {
  it('preserves 14-digit Luhn-valid policy numbers and leading zeros verbatim', () => {
    expect(parseGnpPolicyNumber(LUHN_VALID_14_VISA_PREFIX)).toEqual({
      ok: true,
      value: LUHN_VALID_14_VISA_PREFIX,
    });
    expect(parseGnpPolicyNumber(`  ${LUHN_VALID_14_LEADING_ZERO}  `)).toEqual({
      ok: true,
      value: LUHN_VALID_14_LEADING_ZERO,
    });
  });

  it('flags Excel scientific notation corruption on policy numbers and folios', () => {
    expect(isScientificNotation('3.4821E+13')).toBe(true);
    expect(parseGnpPolicyNumber('3.4821E+13')).toEqual({
      ok: false,
      code: 'scientific_notation_corrupted',
    });
    expect(parseGnpFolio('1.23456E+11')).toEqual({
      ok: false,
      code: 'scientific_notation_corrupted',
    });
  });

  it('validates exact 12-digit folios and rejects wrong lengths', () => {
    expect(parseGnpFolio('001234567890')).toEqual({ ok: true, value: '001234567890' });
    expect(parseGnpFolio('12345678901')).toEqual({ ok: false, code: 'invalid_folio' });
    expect(parseGnpPolicyNumber('1234567890123')).toEqual({
      ok: false,
      code: 'invalid_policy_number',
    });
  });

  it('maps empty and 0 sentinel in optional renewal policy to null', () => {
    expect(parseOptionalGnpRenewalPolicy('')).toEqual({ ok: true, value: null });
    expect(parseOptionalGnpRenewalPolicy('0')).toEqual({ ok: true, value: null });
    expect(parseOptionalGnpRenewalPolicy('  0  ')).toEqual({ ok: true, value: null });
    expect(parseOptionalGnpRenewalPolicy(LUHN_VALID_14_VISA_PREFIX)).toEqual({
      ok: true,
      value: LUHN_VALID_14_VISA_PREFIX,
    });
    expect(parseOptionalGnpRenewalPolicy('3.4821E+13')).toEqual({
      ok: false,
      code: 'scientific_notation_corrupted',
    });
  });
});
