import { describe, expect, it } from 'vitest';
import {
  commissionSummary,
  financeReport,
  paymentSummary,
  type FinancePolicy,
  type FinanceReceipt,
} from './finance';

const policy: FinancePolicy = {
  id: 'p',
  insurer: 'GNP',
  policy_number: '123',
  previous_policy_number: null,
  renewal_policy_number: null,
  start_on: '2026-01-01',
  end_on: '2027-01-01',
  cancelled: false,
  total_premium: 100,
  payments_count: 2,
  payment_status: 'PENDIENTE',
  commission: 12,
  commission_paid: 'PENDIENTE',
  commission_expected_on: null,
};
const first: FinanceReceipt = {
  id: 'a',
  policy_id: 'p',
  number: 1,
  amount: 52,
  due_on: '2026-01-02',
  paid_amount: 52,
  payment_method: null,
};
const second: FinanceReceipt = {
  id: 'b',
  policy_id: 'p',
  number: 2,
  amount: 48,
  due_on: '2026-02-02',
  paid_amount: 0,
  payment_method: null,
};

describe('Finanzas', () => {
  it('preserves the imported payment status until the real receipts cover the premium', () => {
    expect(paymentSummary(policy, [second], '2026-03-01')).toEqual({
      status: 'Pendiente',
      balance: null,
    });
    expect(paymentSummary(policy, [first, second], '2026-02-02')).toEqual({
      status: 'Parcialmente pagada',
      balance: 48,
    });
    expect(paymentSummary(policy, [first, second], '2026-02-03')).toEqual({
      status: 'Vencida',
      balance: 48,
    });
    expect(paymentSummary(policy, [first, { ...second, paid_amount: 48 }], '2026-02-03')).toEqual({
      status: 'Pagada',
      balance: 0,
    });
  });

  it('reconciles a historical paid commission with dated deposits without counting it twice', () => {
    const historical = { ...policy, commission_paid: ' pagada ' };
    const deposit = { id: 'd', policy_id: 'p', amount: 5, deposited_on: '2026-01-11' };
    expect(commissionSummary(historical, [deposit])).toEqual({
      collected: 12,
      outstanding: 0,
      undated: true,
    });
    const report = financeReport(
      { policies: [historical], receipts: [], deposits: [deposit] },
      '2026-01',
      '2026-01-11',
    );
    expect(report.totals).toMatchObject({
      premiums: 10000,
      commissionCollected: 500,
      undatedCollected: 700,
    });
    expect(report.unconfirmed).toHaveLength(1);
  });

  it('forecasts the remaining commission and excludes registered renewals from the next 45 days', () => {
    const due = { ...policy, commission_expected_on: '2026-12-26' };
    const at45Days = {
      ...policy,
      id: 'p45',
      policy_number: '124',
      end_on: '2027-01-16',
      commission: null,
      commission_expected_on: null,
    };
    const at46Days = {
      ...policy,
      id: 'p46',
      policy_number: '125',
      end_on: '2027-01-17',
      commission: null,
      commission_expected_on: null,
    };
    const renewal = {
      ...policy,
      id: 'r',
      policy_number: '456',
      previous_policy_number: '123',
      start_on: '2027-01-01',
      end_on: '2028-01-01',
      commission: null,
    };
    const deposit = { id: 'd', policy_id: 'p', amount: 5, deposited_on: '2026-11-01' };
    const data = { policies: [due], receipts: [first, second], deposits: [deposit] };
    const report = financeReport(data, '2026-12', '2026-12-02');
    expect(report.renewals.map((p) => p.id)).toEqual(['p']);
    expect(report.totals).toMatchObject({
      premiums: 0,
      commissionCollected: 0,
      forecast: 700,
      commissionPending: 700,
      clientPending: 4800,
    });
    expect(
      financeReport(
        { ...data, policies: [due, at45Days, at46Days] },
        '2026-12',
        '2026-12-02',
      ).renewals.map((p) => p.id),
    ).toEqual(['p', 'p45']);
    expect(
      financeReport({ ...data, policies: [due, renewal] }, '2026-12', '2026-12-02').renewals,
    ).toEqual([]);
  });
});
