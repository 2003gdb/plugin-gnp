import { describe, expect, it } from 'vitest';
import {
  addMonths,
  intervalMonths,
  policyAmounts,
  receiptsForPolicy,
  remainingTermCommission,
  type FinancePolicy,
} from './schedule';

const base: FinancePolicy = {
  id: 'p1',
  insurer: 'GNP',
  policyNumber: '100',
  line: 'autos',
  paymentFrequency: 'ANUAL',
  startOn: '2026-03-15',
  endOn: '2027-03-15',
  cancelled: false,
  cancelDate: null,
  cancelCause: null,
  netPremium: 12000,
  commission: 1200,
  renewed: false,
  contactId: 'c1',
  clientName: 'Juan',
};
const policy = (patch: Partial<FinancePolicy>): FinancePolicy => ({ ...base, ...patch });
const range = { fromMonth: '2026-12', toMonth: '2027-11', currentMonth: '2026-12' };

describe('intervalMonths', () => {
  it('reads every payment frequency, accents and case aside', () => {
    expect(intervalMonths('MENSUAL')).toBe(1);
    expect(intervalMonths('Trimestral')).toBe(3);
    expect(intervalMonths('Semestral')).toBe(6);
    expect(intervalMonths('CONTADO')).toBe(12);
    expect(intervalMonths('Anual')).toBe(12);
    expect(intervalMonths(null)).toBe(12);
  });
});

describe('addMonths', () => {
  it('lands on the last day of shorter months', () => {
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2026-11-15', 3)).toBe('2027-02-15');
    expect(addMonths('2026-03-15', -12)).toBe('2025-03-15');
  });
});

describe('policyAmounts', () => {
  it('uses the policy commission when present', () => {
    expect(policyAmounts(base)).toEqual({ netPremium: 12000, commission: 1200, estimated: false });
  });
  it('estimates 10% of prima neta when commission is missing', () => {
    expect(policyAmounts(policy({ commission: null }))).toEqual({
      netPremium: 12000,
      commission: 1200,
      estimated: true,
    });
  });
  it('is null without commission or prima neta', () => {
    expect(policyAmounts(policy({ commission: null, netPremium: null }))).toBeNull();
  });
});

describe('receiptsForPolicy', () => {
  it('pays an annual policy at once, and its renewal only as projected', () => {
    const out = receiptsForPolicy(base, range);
    expect(out.map((r) => [r.month, r.commission, r.projected])).toEqual([['2027-03', 1200, true]]);
  });

  it('pays a monthly policy 1/12 each month, projected after its end', () => {
    const out = receiptsForPolicy(policy({ paymentFrequency: 'MENSUAL' }), range);
    expect(out).toHaveLength(12);
    expect(out[0]).toMatchObject({
      month: '2026-12',
      commission: 100,
      netPremium: 1000,
      projected: false,
    });
    expect(out.find((r) => r.month === '2027-03')?.projected).toBe(true);
    expect(out.filter((r) => r.projected)).toHaveLength(9);
  });

  it('pays a semiannual policy twice a year', () => {
    const out = receiptsForPolicy(
      policy({ paymentFrequency: 'SEMESTRAL', startOn: '2026-06-01', endOn: '2027-06-01' }),
      range,
    );
    expect(out.map((r) => [r.month, r.commission, r.projected])).toEqual([
      ['2026-12', 600, false],
      ['2027-06', 600, true],
    ]);
  });

  it('does not project a renewed or cancelled policy', () => {
    expect(receiptsForPolicy(policy({ renewed: true }), range)).toEqual([]);
    expect(receiptsForPolicy(policy({ cancelled: true, cancelDate: '2026-05-01' }), range)).toEqual(
      [],
    );
  });

  it('keeps a cancelled policy receipts before its cancellation', () => {
    const out = receiptsForPolicy(
      policy({ paymentFrequency: 'MENSUAL', cancelled: true, cancelDate: '2026-06-01' }),
      { fromMonth: '2026-01', toMonth: '2026-12', currentMonth: '2026-12' },
    );
    expect(out.map((r) => r.month)).toEqual(['2026-03', '2026-04', '2026-05']);
  });

  it('reads an end on or before the start as a one-year term', () => {
    for (const endOn of ['2026-03-15', '2025-03-15']) {
      const out = receiptsForPolicy(policy({ paymentFrequency: 'CONTADO', endOn }), range);
      expect(out.map((r) => [r.month, r.commission, r.projected])).toEqual([
        ['2027-03', 1200, true],
      ]);
    }
  });

  it('projects a renewal as one year, even after a shorter term', () => {
    const out = receiptsForPolicy(
      policy({ paymentFrequency: 'MENSUAL', startOn: '2026-03-14', endOn: '2027-02-14' }),
      range,
    );
    const total = out.reduce((sum, r) => sum + r.commission, 0);
    expect(out).toHaveLength(12);
    // Dec and Jan: 2/11 of this term; Feb–Nov: 10/12 of the renewal.
    expect(total).toBeCloseTo((1200 * 2) / 11 + (1200 * 10) / 12);
  });

  it('counts nothing without dates or amounts', () => {
    expect(receiptsForPolicy(policy({ startOn: null, endOn: null }), range)).toEqual([]);
    expect(receiptsForPolicy(policy({ commission: null, netPremium: null }), range)).toEqual([]);
  });

  it('does not project policies that already ended before this month', () => {
    const out = receiptsForPolicy(policy({ startOn: '2025-10-01', endOn: '2026-10-01' }), range);
    expect(out).toEqual([]);
  });

  it('shows past months of the current term but no past projections', () => {
    const out = receiptsForPolicy(policy({ paymentFrequency: 'MENSUAL' }), {
      fromMonth: '2026-03',
      toMonth: '2026-03',
      currentMonth: '2026-12',
    });
    expect(out).toHaveLength(1);
    expect(out[0]?.projected).toBe(false);
  });
});

describe('remainingTermCommission', () => {
  it('puts the rest of the year at risk for a monthly receipt', () => {
    const monthly = policy({ paymentFrequency: 'MENSUAL' });
    // Term Mar 2026 – Mar 2027: December, January and February are left.
    expect(remainingTermCommission(monthly, '2026-12-15')).toBeCloseTo(300);
    expect(remainingTermCommission(monthly, '2026-03-15')).toBeCloseTo(1200);
  });
  it('puts the whole commission at risk for an annual receipt', () => {
    expect(remainingTermCommission(base, '2026-03-15')).toBe(1200);
  });
  it('keeps at least the last receipt past the term', () => {
    expect(
      remainingTermCommission(policy({ paymentFrequency: 'MENSUAL' }), '2027-06-01'),
    ).toBeCloseTo(100);
  });
  it('falls back to one receipt without dates', () => {
    expect(
      remainingTermCommission(
        policy({ paymentFrequency: 'MENSUAL', startOn: null, endOn: null }),
        '2026-12-01',
      ),
    ).toBeCloseTo(100);
  });
});
