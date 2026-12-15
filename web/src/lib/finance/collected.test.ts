import { describe, expect, it } from 'vitest';
import { policyKey, withStatus, type PaidReceipt } from './collected';
import { receiptsForPolicy, type FinancePolicy } from './schedule';

const monthly: FinancePolicy = {
  id: 'p1',
  insurer: 'GNP',
  policyNumber: '000100',
  line: 'autos',
  paymentFrequency: 'MENSUAL',
  startOn: '2026-06-10',
  endOn: '2027-06-10',
  cancelled: false,
  cancelDate: null,
  cancelCause: null,
  netPremium: 12000,
  commission: 1200,
  renewed: false,
  contactId: 'c1',
  clientName: 'Ana',
};
const range = { fromMonth: '2026-06', toMonth: '2027-07', currentMonth: '2026-12' };
const paid = (periodStart: string, paidOn: string): PaidReceipt => ({
  carrier: 'gnp',
  policyNumber: '100',
  periodStart,
  paidOn,
});

function statusByMonth(receipts: readonly PaidReceipt[], policy = monthly): string[] {
  const scheduled = receiptsForPolicy(policy, range);
  return withStatus({ scheduled, paid: receipts, policies: [policy], range })
    .map((r) => `${r.month} ${r.status} ${String(Math.round(r.commission))}`)
    .sort();
}

describe('withStatus', () => {
  it('splits months by the first paid report: sin reporte before, cobrado or por cobrar after', () => {
    const out = statusByMonth([paid('2026-10-10', '2026-10-12'), paid('2026-11-10', '2026-12-02')]);
    expect(out.filter((r) => r.startsWith('2026-'))).toEqual([
      '2026-06 sin_reporte 100',
      '2026-07 sin_reporte 100',
      '2026-08 sin_reporte 100',
      '2026-09 sin_reporte 100',
      '2026-10 cobrado 100',
      '2026-12 cobrado 100', // November's receipt, paid in December
      '2026-12 por_cobrar 100',
    ]);
    expect(out).toContain('2027-06 si_renueva 100');
  });

  it('counts the payment in the month the client paid, not the due month', () => {
    const out = statusByMonth([paid('2026-11-10', '2026-12-02')]);
    expect(out).toContain('2026-12 cobrado 100');
    expect(out).not.toContain('2026-11 por_cobrar 100');
  });

  it('without any paid report, past months are sin reporte and from this month on por cobrar', () => {
    const out = statusByMonth([]);
    expect(out).toContain('2026-11 sin_reporte 100');
    expect(out).toContain('2026-12 por_cobrar 100');
  });

  it('an annual receipt paid counts its whole commission once', () => {
    const annual = {
      ...monthly,
      paymentFrequency: 'ANUAL',
      startOn: '2026-10-01',
      endOn: '2027-10-01',
    };
    const out = statusByMonth([paid('2026-10-01', '2026-10-20')], annual);
    expect(out.filter((r) => !r.includes('si_renueva'))).toEqual(['2026-10 cobrado 1200']);
  });

  it('matches report and portfolio numbers with or without leading zeros and accents', () => {
    expect(policyKey('Quálitas', '000123')).toBe(policyKey('qualitas', '123'));
  });
});
