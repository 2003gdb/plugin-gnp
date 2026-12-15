import { describe, expect, it } from 'vitest';
import { withStatus, type StatusReceipt } from './collected';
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
  cancelCause: null,
  netPremium: 12000,
  commission: 1200,
  renewed: false,
  contactId: 'c1',
  clientName: 'Juan',
};

const EMPTY = {
  netPremium: 0,
  collected: 0,
  pending: 0,
  unreported: 0,
  projected: 0,
  clawback: 0,
  rows: [],
};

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

  it('keeps a discount apart: positive in clawback, out of prima neta', () => {
    const range = { fromMonth: '2027-02', toMonth: '2027-02', currentMonth: '2026-12' };
    const discount: StatusReceipt = {
      policy,
      month: '2027-02',
      netPremium: 4800,
      commission: -480,
      projected: false,
      estimated: true,
      status: 'descuento',
    };
    const [month] = groupByMonth([discount], range).months;
    expect([month?.clawback, month?.netPremium, month?.collected]).toEqual([480, 0, 0]);
  });

  describe('row order (owner, 2026-12-14)', () => {
    const range = { fromMonth: '2027-02', toMonth: '2027-02', currentMonth: '2026-12' };
    // One receipt of the month: who pays it, and its prima neta.
    const receipt = (id: string, contactId: string | null, netPremium: number): StatusReceipt => ({
      policy: { ...policy, id, contactId, clientName: contactId ?? 'Sin cliente' },
      month: '2027-02',
      netPremium,
      commission: netPremium / 10,
      projected: false,
      estimated: false,
      status: 'por_cobrar',
    });
    const order = (
      receipts: StatusReceipt[],
      positions: ReadonlyMap<string, number> = new Map(),
    ): string[] => {
      const out = groupByMonth(receipts, range, positions);
      return (out.months[0]?.rows ?? []).map((r) => out.policies[r.policy]?.id ?? '');
    };

    it('puts the most urgent client of Por atender first, whatever it pays', () => {
      const receipts = [receipt('rich', 'a', 5000), receipt('late', 'b', 100), receipt('mid', 'c', 900)];
      const positions = new Map([
        ['b', 0],
        ['c', 1],
      ]);
      expect(order(receipts, positions)).toEqual(['late', 'mid', 'rich']);
    });

    it('then the client who pays most in the month, all their policies added up', () => {
      const receipts = [
        receipt('big-1', 'a', 3000),
        receipt('single', 'b', 4000),
        receipt('big-2', 'a', 2500),
        receipt('small', 'c', 100),
      ];
      // a: 5500 across two policies, b: 4000, c: 100; each client's policies stay together.
      expect(order(receipts)).toEqual(['big-1', 'big-2', 'single', 'small']);
    });

    it('then the most expensive prima within one client, and treats a row without client alone', () => {
      const receipts = [
        receipt('cheap', 'a', 1000),
        receipt('dear', 'a', 3000),
        receipt('orphan', null, 4000),
      ];
      expect(order(receipts)).toEqual(['dear', 'cheap', 'orphan']);
    });

    it('no longer groups by Cobrado, Por cobrar and the rest', () => {
      const paid: StatusReceipt = { ...receipt('paid', 'a', 9000), status: 'cobrado' };
      const open = receipt('open', 'b', 100);
      expect(order([paid, open], new Map([['b', 0]]))).toEqual(['open', 'paid']);
    });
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
