import { describe, expect, it } from 'vitest';
import { policySchema } from './policy.ts';

const EMPTY = {
  clientType: 'prospecto',
  lines: [],
  nextContactOn: '',
  policyNumber: '',
  policyStartOn: '',
  coverage: '',
};

describe('policySchema', () => {
  it('turns empty fields into nulls', () => {
    expect(policySchema.parse(EMPTY)).toEqual({
      clientType: 'prospecto',
      lines: [],
      nextContactOn: null,
      policyNumber: null,
      policyStartOn: null,
      coverage: null,
    });
  });

  it('keeps a full policy, trimmed, with each line once', () => {
    const parsed = policySchema.parse({
      clientType: 'cliente',
      lines: ['autos', 'vida', 'autos'],
      nextContactOn: '2026-12-01',
      policyNumber: ' GNP-123 ',
      policyStartOn: '2026-01-15',
      coverage: 'Amplia',
    });
    expect(parsed).toEqual({
      clientType: 'cliente',
      lines: ['autos', 'vida'],
      nextContactOn: '2026-12-01',
      policyNumber: 'GNP-123',
      policyStartOn: '2026-01-15',
      coverage: 'Amplia',
    });
  });

  it('refuses unknown types and lines, bad dates and long text', () => {
    expect(policySchema.safeParse({ ...EMPTY, clientType: 'vip' }).success).toBe(false);
    expect(policySchema.safeParse({ ...EMPTY, lines: ['barcos'] }).success).toBe(false);
    expect(policySchema.safeParse({ ...EMPTY, nextContactOn: '01/12/2026' }).success).toBe(false);
    expect(policySchema.safeParse({ ...EMPTY, policyNumber: 'x'.repeat(61) }).success).toBe(false);
    expect(policySchema.safeParse({ ...EMPTY, coverage: 'x'.repeat(501) }).success).toBe(false);
  });
});
