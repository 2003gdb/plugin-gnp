import { describe, expect, it } from 'vitest';
import { carrierPolicyKey, insurerKey, policyNumberKey } from './carrier-keys';

describe('insurerKey (mirrors SQL public.insurer_key)', () => {
  it('lowercases, drops accents and collapses spaces', () => {
    expect(insurerKey('Quálitas')).toBe('qualitas');
    expect(insurerKey('QUALITAS')).toBe('qualitas');
    expect(insurerKey('  GNP   Seguros ')).toBe('gnp seguros');
    expect(insurerKey('Peñafiel')).toBe('penafiel');
  });
  it('returns empty for blank input', () => {
    expect(insurerKey('   ')).toBe('');
    expect(insurerKey(null)).toBe('');
  });
});

describe('policyNumberKey (mirrors SQL public.policy_number_key)', () => {
  it('strips leading zeros from digit-only numbers', () => {
    expect(policyNumberKey('00001000000001')).toBe('1000000001');
    expect(policyNumberKey('1000000001')).toBe('1000000001');
    expect(policyNumberKey(' 0012 ')).toBe('12');
  });
  it("returns '0' when only zeros", () => {
    expect(policyNumberKey('0000')).toBe('0');
  });
  it('trims non-numeric numbers without changing them', () => {
    expect(policyNumberKey(' AB-0012 ')).toBe('AB-0012');
    expect(policyNumberKey('00A1')).toBe('00A1');
  });
  it('returns empty for blank input', () => {
    expect(policyNumberKey('')).toBe('');
    expect(policyNumberKey(undefined)).toBe('');
  });
});

describe('carrierPolicyKey', () => {
  it('links a 9-digit and a 14-digit GNP number and separates insurers', () => {
    expect(carrierPolicyKey('GNP', '000123456789')).toBe(carrierPolicyKey('gnp', '123456789'));
    expect(carrierPolicyKey('Quálitas', '123456789')).not.toBe(
      carrierPolicyKey('gnp', '123456789'),
    );
  });
  it('is empty without a policy number', () => {
    expect(carrierPolicyKey('GNP', null)).toBe('');
  });
});
