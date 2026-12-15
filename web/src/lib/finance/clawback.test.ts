import { describe, expect, it } from 'vitest';
import { clawbackFor, unusedShare } from './clawback';
import type { FinancePolicy } from './schedule';

// Annual policy, $12,000 prima neta, 2026-01-01 → 2027-01-01 (365 days).
const base: FinancePolicy = {
  id: 'p1',
  insurer: 'GNP',
  policyNumber: '100',
  line: 'autos',
  paymentFrequency: 'ANUAL',
  startOn: '2026-01-01',
  endOn: '2027-01-01',
  cancelled: true,
  cancelDate: '2026-07-02',
  cancelCause: 'a_peticion',
  netPremium: 12000,
  commission: 1200,
  renewed: false,
  contactId: 'c1',
  clientName: 'Juan',
};
const policy = (patch: Partial<FinancePolicy>): FinancePolicy => ({ ...base, ...patch });

describe('unusedShare', () => {
  it('is the days left of a paid annual receipt', () => {
    expect(unusedShare(base, '2026-07-02')).toBeCloseTo(183 / 365);
  });

  it('counts only what the current monthly receipt still covers', () => {
    // The July receipt (Jul 1 → Aug 1, 31 days) has 30 days left; 1 of 12 receipts.
    expect(unusedShare(policy({ paymentFrequency: 'MENSUAL' }), '2026-07-02')).toBeCloseTo(
      30 / 31 / 12,
    );
  });

  it('is zero on a receipt due day: nothing paid ahead', () => {
    expect(unusedShare(policy({ paymentFrequency: 'MENSUAL' }), '2026-07-01')).toBe(0);
  });
});

describe('clawbackFor', () => {
  it('takes 10% of the 80% of unused prima neta the client gets back when they ask', () => {
    const r = clawbackFor(base);
    const back = 12000 * (183 / 365) * 0.8;
    expect(r?.month).toBe('2026-07');
    expect(r?.status).toBe('descuento');
    expect(r?.netPremium).toBeCloseTo(back);
    expect(r?.commission).toBeCloseTo(-back * 0.1);
  });

  it('returns all the unused prima neta when the insurer cancels', () => {
    const r = clawbackFor(policy({ cancelCause: 'aseguradora' }));
    expect(r?.commission).toBeCloseTo(-12000 * (183 / 365) * 0.1);
  });

  it('takes nothing for falta de pago, pérdida total, sustitución or no cause', () => {
    for (const cancelCause of ['falta_pago', 'perdida_total', 'sustitucion', null]) {
      expect(clawbackFor(policy({ cancelCause }))).toBeNull();
    }
  });

  it('needs a cancellation date and a cancelled policy', () => {
    expect(clawbackFor(policy({ cancelDate: null }))).toBeNull();
    expect(clawbackFor(policy({ cancelled: false }))).toBeNull();
  });

  it('uses the Comisión share when prima neta is unknown', () => {
    const r = clawbackFor(policy({ netPremium: null }));
    expect(r?.commission).toBeCloseTo(-1200 * (183 / 365) * 0.8);
  });
});
