import { describe, expect, it } from 'vitest';
import { formatPolicyNumber } from './policy-number';

describe('formatPolicyNumber', () => {
  it('drops the leading zeros GNP pads policy numbers with', () => {
    expect(formatPolicyNumber('0000000071234567')).toBe('71234567');
    expect(formatPolicyNumber(' 0071234567 ')).toBe('71234567');
    expect(formatPolicyNumber('71234567')).toBe('71234567');
  });

  it('keeps numbers that are only zeros or not numeric at the start', () => {
    expect(formatPolicyNumber('0000')).toBe('0000');
    expect(formatPolicyNumber('A-0012')).toBe('A-0012');
  });
});
