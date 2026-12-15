import { describe, expect, it } from 'vitest';
import type {
  AttentionTaskItem,
  QueueFollowupRow,
  QueueReceiptRow,
  QueueRenewalRow,
} from '@/lib/crm/attention-queue';
import { computeFollowupSavings, parseItemKey, type SavingsInput } from './followup-savings';
import type { FinancePolicy } from './schedule';

const policy = (patch: Partial<FinancePolicy>): FinancePolicy => ({
  id: 'p1',
  insurer: 'GNP',
  policyNumber: '100',
  line: 'autos',
  paymentFrequency: 'MENSUAL',
  startOn: '2026-03-01',
  endOn: '2027-03-01',
  cancelled: false,
  cancelDate: null,
  cancelCause: null,
  netPremium: 12000,
  commission: 1200,
  renewed: false,
  contactId: 'c1',
  clientName: 'Juan',
  ...patch,
});

const receipt = (patch: Partial<QueueReceiptRow>): QueueReceiptRow => ({
  carrier: 'gnp',
  report_kind: 'pending_receipts',
  policy_number: '100',
  external_folio: 'F1',
  line: 'autos',
  client_name: 'Juan',
  amount_centavos: 116000,
  currency: 'MXN',
  period_start: '2026-12-01',
  period_end: '2027-01-01',
  channel: 'bank_debit',
  carrier_status: 'rechazado',
  raw_carrier_status: null,
  paid_on: null,
  cancelled_on: null,
  is_additional_contribution: false,
  observed_at: '2026-12-03T10:00:00Z',
  ...patch,
});

const followup = (patch: Partial<QueueFollowupRow>): QueueFollowupRow => ({
  item_key: 'rechazo:100:F1',
  contact_id: 'c1',
  policy_id: 'p1',
  reason: 'rechazo',
  status: 'contactado',
  contacted_at: '2026-12-04T10:00:00Z',
  resolved_at: null,
  snooze_until: null,
  undone_at: null,
  ...patch,
});

const item = (patch: Partial<AttentionTaskItem>): AttentionTaskItem => ({
  itemKey: 'rechazo:100:F1',
  milestone: 'urgent',
  baseMilestone: 'urgent',
  followupStatus: 'pendiente',
  category: 'rechazo',
  contactId: 'c1',
  policyId: 'p1',
  policyNumber: '100',
  clientName: 'Juan',
  phone: null,
  waDigits: null,
  shortTag: 'Rechazo',
  tone: 'red',
  policySummary: 'GNP',
  amountSummary: null,
  suggestedSnoozeDays: 2,
  contactedAt: null,
  snoozeUntil: null,
  daysUntil: null,
  ...patch,
});

const input = (patch: Partial<SavingsInput>): SavingsInput => ({
  today: '2026-12-13',
  openItems: [],
  followups: [],
  receipts: [],
  renewals: [],
  policies: [policy({})],
  ...patch,
});

describe('parseItemKey', () => {
  it('reads every alert key', () => {
    expect(parseItemKey('rechazo:100:F1')).toEqual({
      kind: 'rechazo',
      policyNumber: '100',
      folio: 'F1',
    });
    expect(parseItemKey('renovacion:100:2027-03-01')).toEqual({
      kind: 'renovacion',
      policyNumber: '100',
      folio: null,
    });
    expect(parseItemKey('cancelacion:100')).toEqual({
      kind: 'cancelacion',
      policyNumber: '100',
      folio: null,
    });
    expect(parseItemKey('bot:abc')).toBeNull();
  });
});

describe('computeFollowupSavings', () => {
  it('counts a rejected monthly receipt as the rest of the year at risk', () => {
    const out = computeFollowupSavings(input({ openItems: [item({})], receipts: [receipt({})] }));
    // December, January, February of a Mar–Mar term.
    expect(out.atRisk).toEqual({ amount: 300, count: 1 });
  });

  it('counts a renewal at risk as the next term commission', () => {
    const out = computeFollowupSavings(
      input({
        openItems: [item({ itemKey: 'renovacion:100:2027-03-01', category: 'renovacion' })],
      }),
    );
    expect(out.atRisk.amount).toBe(1200);
  });

  it('ignores bot items', () => {
    const out = computeFollowupSavings(
      input({ openItems: [item({ itemKey: 'bot:x', category: 'bot' })] }),
    );
    expect(out.atRisk).toEqual({ amount: 0, count: 0 });
  });

  it('saves a contacted receipt that a later report shows paid', () => {
    const out = computeFollowupSavings(
      input({
        followups: [followup({})],
        receipts: [
          receipt({}),
          receipt({
            report_kind: 'paid_receipts',
            paid_on: '2026-12-08',
            observed_at: '2026-12-10T10:00:00Z',
          }),
        ],
      }),
    );
    expect(out.saved).toEqual({ amount: 300, count: 1 });
  });

  it('does not save a receipt paid before the contact, or still open', () => {
    const paidBefore = receipt({
      report_kind: 'paid_receipts',
      observed_at: '2026-12-03T11:00:00Z',
    });
    expect(
      computeFollowupSavings(
        input({ followups: [followup({})], receipts: [receipt({}), paidBefore] }),
      ).saved.amount,
    ).toBe(0);
    const later = receipt({ report_kind: 'paid_receipts', observed_at: '2026-12-10T10:00:00Z' });
    expect(
      computeFollowupSavings(
        input({ followups: [followup({})], receipts: [receipt({}), later], openItems: [item({})] }),
      ).saved.amount,
    ).toBe(0);
  });

  it('saves a contacted renewal once renewed', () => {
    const renewal: QueueRenewalRow = {
      carrier: 'gnp',
      policy_number: '100',
      renewed_policy_number: '200',
      line: 'autos',
      client_name: 'Juan',
      vehicle_description: null,
      renewal_status: 'renovada',
      rejection_reason: null,
      start_on: '2026-03-01',
      end_on: '2027-03-01',
      payment_frequency: 'MENSUAL',
      channel: 'bank_debit',
      previous_premium_centavos: null,
      new_premium_centavos: null,
      observed_at: '2026-12-10T10:00:00Z',
    };
    const out = computeFollowupSavings(
      input({
        followups: [followup({ item_key: 'renovacion:100:2027-03-01' })],
        renewals: [renewal],
      }),
    );
    expect(out.saved).toEqual({ amount: 1200, count: 1 });
  });

  it('ignores undone follow-ups', () => {
    const paid = receipt({ report_kind: 'paid_receipts', observed_at: '2026-12-10T10:00:00Z' });
    const out = computeFollowupSavings(
      input({
        followups: [followup({ undone_at: '2026-12-05T00:00:00Z' })],
        receipts: [receipt({}), paid],
      }),
    );
    expect(out.saved.amount).toBe(0);
  });

  it('counts a cancelled policy with an unmarked alert as not recovered', () => {
    const out = computeFollowupSavings(
      input({
        policies: [policy({ cancelled: true, cancelDate: '2027-01-15' })],
        receipts: [receipt({})],
      }),
    );
    // January and February left when it was cancelled.
    expect(out.lost).toEqual({ amount: 200, count: 1 });
  });

  it('does not count as lost a cancelled policy the agent followed up, or one never alerted', () => {
    const cancelled = policy({ cancelled: true, cancelDate: '2027-01-15' });
    expect(
      computeFollowupSavings(
        input({ policies: [cancelled], receipts: [receipt({})], followups: [followup({})] }),
      ).lost.count,
    ).toBe(0);
    expect(computeFollowupSavings(input({ policies: [cancelled] })).lost.count).toBe(0);
  });

  it('does not count a confirmed cancellation as lost when only the cancellation was reported', () => {
    const cancelled = policy({ cancelled: true, cancelDate: '2027-01-15' });
    const out = computeFollowupSavings(
      input({
        policies: [cancelled],
        receipts: [receipt({ report_kind: 'cancelled_receipts', carrier_status: 'cancelado' })],
      }),
    );
    expect(out.lost.count).toBe(0);
  });
});
