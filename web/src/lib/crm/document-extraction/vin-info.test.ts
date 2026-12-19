import { describe, expect, it } from 'vitest';
import { vinBrand, vinModelYear } from './vin-info';

describe('vin-info', () => {
  it('maps unambiguous WMIs to brands and skips rebadged WMIs', () => {
    expect(vinBrand('5KBRL5840EB000001')).toBe('Honda');
    expect(vinBrand('3N1CN7AD5KL000001')).toBe('Nissan');
    expect(vinBrand('3VV2B7AX0KM000001')).toBe('Volkswagen');
    expect(vinBrand('ML32A3HJ0KH000001')).toBeUndefined();
  });

  it('decodes ISO 3779 10th-character model year within the modern insured window', () => {
    expect(vinModelYear('5KBRL5840EB000001', 2026)).toBe('2014');
    expect(vinModelYear('3N1CN7AD5KL000001', 2026)).toBe('2019');
    expect(vinModelYear('3N1CN7AD5SL000001', 2026)).toBe('2025');
    expect(vinModelYear('INVALID', 2026)).toBeUndefined();
  });
});
