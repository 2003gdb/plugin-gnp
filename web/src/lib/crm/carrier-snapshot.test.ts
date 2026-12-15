import { describe, expect, it } from 'vitest';
import {
  buildCarrierPolicySnapshot,
  isAgentCollection,
  snapshotFor,
  type ReceiptObservationSummary,
  type RenewalObservationSummary,
  withUnconfirmedPayments,
} from './carrier-snapshot';

function renewal(overrides: Partial<RenewalObservationSummary>): RenewalObservationSummary {
  return {
    carrier: 'qualitas',
    policy_number: '1000000001',
    renewal_status: 'por_renovar',
    end_on: '2026-12-20',
    observed_at: '2026-12-01T10:00:00Z',
    ...overrides,
  };
}

function statusOf(renewals: readonly RenewalObservationSummary[]): string | undefined {
  const snapshot = buildCarrierPolicySnapshot([], renewals);
  return snapshotFor(snapshot, 'qualitas', '1000000001').renewal?.renewal_status;
}

describe('renewal precedence within one cycle', () => {
  it('a terminal status beats por_renovar even when por_renovar is the newer upload', () => {
    expect(
      statusOf([
        renewal({ renewal_status: 'renovada', observed_at: '2026-12-01T10:00:00Z' }),
        renewal({ renewal_status: 'por_renovar', observed_at: '2026-12-09T10:00:00Z' }),
      ]),
    ).toBe('renovada');
    expect(
      statusOf([
        renewal({ renewal_status: 'por_renovar', observed_at: '2026-12-09T10:00:00Z' }),
        renewal({ renewal_status: 'cancelada_no_renovable', observed_at: '2026-12-01T10:00:00Z' }),
      ]),
    ).toBe('cancelada_no_renovable');
  });

  it('between two terminal statuses the newer upload wins', () => {
    expect(
      statusOf([
        renewal({ renewal_status: 'cancelada_no_renovable', observed_at: '2026-12-02T10:00:00Z' }),
        renewal({ renewal_status: 'renovada', observed_at: '2026-12-05T10:00:00Z' }),
      ]),
    ).toBe('renovada');
    expect(
      statusOf([
        renewal({ renewal_status: 'renovada', observed_at: '2026-12-05T10:00:00Z' }),
        renewal({ renewal_status: 'cancelada_no_renovable', observed_at: '2026-12-08T10:00:00Z' }),
      ]),
    ).toBe('cancelada_no_renovable');
  });

  it('a newer por_renovar for a later end date is a new cycle and is not overridden', () => {
    expect(
      statusOf([
        renewal({
          renewal_status: 'renovada',
          end_on: '2025-12-20',
          observed_at: '2025-12-01T10:00:00Z',
        }),
        renewal({
          renewal_status: 'por_renovar',
          end_on: '2026-12-20',
          observed_at: '2026-12-01T10:00:00Z',
        }),
      ]),
    ).toBe('por_renovar');
  });
});

describe('isAgentCollection', () => {
  it('treats unknown channel as agent collection only for carriers without a channel', () => {
    expect(isAgentCollection({ carrier: 'qualitas', channel: 'unknown' })).toBe(true);
    expect(isAgentCollection({ carrier: 'gnp', channel: 'unknown' })).toBe(false);
    expect(isAgentCollection({ carrier: 'gnp', channel: 'agent_collection' })).toBe(true);
    expect(isAgentCollection({ carrier: 'qualitas', channel: 'bank_debit' })).toBe(false);
  });
});

describe('unconfirmed payments', () => {
  const receipt = (
    folio: string,
    over: Partial<ReceiptObservationSummary> = {},
  ): ReceiptObservationSummary => ({
    carrier: 'gnp',
    policy_number: '00000761604727',
    external_folio: folio,
    report_kind: 'pending_receipts',
    channel: 'agent_collection',
    carrier_status: 'pendiente_exigible',
    period_start: '2026-12-21',
    period_end: '2027-12-21',
    is_additional_contribution: false,
    observed_at: '2026-12-08T22:33:47Z',
    ...over,
  });
  const unconfirmed = (
    current: readonly ReceiptObservationSummary[],
    previous: readonly ReceiptObservationSummary[],
  ): readonly string[] =>
    snapshotFor(
      withUnconfirmedPayments(buildCarrierPolicySnapshot(current, []), previous),
      'gnp',
      '761604727',
    ).unconfirmed.map((r) => r.external_folio);

  // Real case, policy 761604727: the receipt left the pending report but is not in the paid one.
  it('flags a receipt that left the pending report without a paid or cancelled trace', () => {
    expect(unconfirmed([], [receipt('031043282990')])).toEqual(['031043282990']);
  });

  it('does not flag a receipt that is still pending, paid or cancelled', () => {
    const still = receipt('1', { observed_at: '2026-12-14T22:09:56Z' });
    const paid = receipt('2', {
      report_kind: 'paid_receipts',
      observed_at: '2026-12-14T22:09:59Z',
    });
    const cancelled = receipt('3', { report_kind: 'cancelled_receipts' });
    expect(
      unconfirmed([still, paid, cancelled], [receipt('1'), receipt('2'), receipt('3')]),
    ).toEqual([]);
  });

  it('ignores additional contributions and keeps one row per folio', () => {
    const extra = receipt('9', { is_additional_contribution: true });
    const twice = [receipt('5'), receipt('5', { observed_at: '2026-12-10T00:00:00Z' })];
    expect(unconfirmed([], [extra, ...twice])).toEqual(['5']);
  });

  it('does not leak into the current receipts', () => {
    const snapshot = withUnconfirmedPayments(buildCarrierPolicySnapshot([], []), [
      receipt('031043282990'),
    ]);
    expect(snapshotFor(snapshot, 'gnp', '761604727').receipts).toEqual([]);
  });
});
