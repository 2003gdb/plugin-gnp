import { describe, expect, it } from 'vitest';
import { withStatus } from './collected';
import { groupByMonth, shiftMonth } from './months';
import { receiptsForPolicy, type FinancePolicy } from './schedule';

const policy: FinancePolicy = {
  id: 'p1',
  insurer: 'GNP',
  policyNumber: '100',
  line: 'autos',
  paymentFrequency: 'MENSUAL',
  startOn: '2026-03-15',
  endOn: '2027-03-15',
  cancelled: false,
  cancelDate: null,
  netPremium: 12000,
  commission: 1200,
  renewed: false,
  contactId: 'c1',
  clientName: 'Juan',
};

const EMPTY = { netPremium: 0, collected: 0, pending: 0, unreported: 0, projected: 0, rows: [] };

describe('shiftMonth', () => {
  it('crosses years', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
  });
});

describe('groupByMonth', () => {
  it('lists every month with its totals, sure money apart from renewals', () => {
    const range = { fromMonth: '2027-02', toMonth: '2027-04', currentMonth: '2026-12' };
    const scheduled = receiptsForPolicy(policy, range);
    const out = groupByMonth(withStatus({ scheduled, paid: [], policies: [policy], range }), range);
    expect(out.policies).toEqual([
      {
        id: 'p1',
        insurer: 'GNP',
        paymentFrequency: 'MENSUAL',
        clientName: 'Juan',
        contactId: 'c1',
      },
    ]);
    expect(out.months.map((m) => [m.month, m.pending, m.projected, m.rows.length])).toEqual([
      ['2027-02', 100, 0, 1],
      ['2027-03', 0, 100, 1],
      ['2027-04', 0, 100, 1],
    ]);
    expect(out.months[0]?.netPremium).toBe(1000);
  });

  it('keeps empty months', () => {
    const range = { fromMonth: '2026-01', toMonth: '2026-02', currentMonth: '2026-12' };
    const out = groupByMonth([], range);
    expect(out.months).toEqual([
      { ...EMPTY, month: '2026-01' },
      { ...EMPTY, month: '2026-02' },
    ]);
  });
});
