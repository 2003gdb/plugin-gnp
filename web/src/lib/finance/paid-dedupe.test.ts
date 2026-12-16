import { describe, expect, it } from 'vitest';
import { withStatus } from './collected';
import { deduplicatePaidReceipts, type PaidReceiptObservationRow } from './paid-dedupe';
import type { FinancePolicy } from './schedule';

function row(overrides: Partial<PaidReceiptObservationRow>): PaidReceiptObservationRow {
  return {
    id: 'obs-1',
    carrier: 'qualitas',
    policy_number: '1000000001',
    external_folio: 'Q-FOLIO-01',
    period_start: '2026-10-05',
    paid_on: '2026-10-05',
    observed_at: '2026-10-10T10:00:00Z',
    extra: { endorsement: '000000' },
    ...overrides,
  };
}

describe('deduplicatePaidReceipts', () => {
  it('collapses a Qualitas folio whose paid_on changed between exports into one commission and flags the conflict', () => {
    const first = row({
      id: 'obs-1',
      period_start: '2026-10-05',
      paid_on: '2026-10-05',
      observed_at: '2026-10-10T10:00:00Z',
    });
    const adjusted = row({
      id: 'obs-2',
      period_start: '2026-10-08',
      paid_on: '2026-10-08',
      observed_at: '2026-11-01T10:00:00Z',
    });

    // Reverse input order to verify observed_at sorting is deterministic across upload chunks.
    const result = deduplicatePaidReceipts([adjusted, first]);
    expect(result.receipts).toEqual([
      {
        carrier: 'qualitas',
        policyNumber: '1000000001',
        periodStart: '2026-10-08',
        paidOn: '2026-10-08',
      },
    ]);
    expect(result.conflicts).toEqual([
      {
        carrier: 'qualitas',
        policyNumber: '1000000001',
        externalFolio: 'Q-FOLIO-01',
        previousPaidOn: '2026-10-05',
        latestPaidOn: '2026-10-08',
      },
    ]);

    const policy: FinancePolicy = {
      id: 'pol-1',
      insurer: 'Quálitas',
      policyNumber: '001000000001',
      line: 'autos',
      paymentFrequency: 'ANUAL',
      startOn: '2026-10-01',
      endOn: '2027-10-01',
      cancelled: false,
      cancelDate: null,
      cancelCause: null,
      netPremium: 10000,
      commission: 1000,
      renewed: false,
      contactId: 'c-1',
      clientName: 'Cliente Demo',
    };
    const cobrado = withStatus({
      scheduled: [],
      paid: result.receipts,
      policies: [policy],
      range: { fromMonth: '2026-10', toMonth: '2026-10', currentMonth: '2026-12' },
    }).filter((r) => r.status === 'cobrado');
    expect(cobrado).toHaveLength(1);
    expect(cobrado[0]?.commission).toBe(1000);
  });

  it('keeps distinct endorsements for Qualitas separate', () => {
    const base = row({ id: 'obs-1', extra: { endorsement: '000000' } });
    const endorsement = row({ id: 'obs-2', extra: { endorsement: '000001' } });
    const result = deduplicatePaidReceipts([base, endorsement]);
    expect(result.receipts).toHaveLength(2);
    expect(result.conflicts).toEqual([]);
  });

  it('keeps distinct coverage periods for GNP separate and deduplicates exact repeats', () => {
    const oct = row({
      id: 'obs-1',
      carrier: 'gnp',
      policy_number: '00000123456789',
      external_folio: '001',
      period_start: '2026-10-01',
      paid_on: '2026-10-03',
      extra: {},
    });
    const octRepeat = row({
      id: 'obs-2',
      carrier: 'gnp',
      policy_number: '123456789',
      external_folio: '001',
      period_start: '2026-10-01',
      paid_on: '2026-10-03',
      observed_at: '2026-10-20T10:00:00Z',
      extra: {},
    });
    const nov = row({
      id: 'obs-3',
      carrier: 'gnp',
      policy_number: '00000123456789',
      external_folio: '002',
      period_start: '2026-11-01',
      paid_on: '2026-11-02',
      extra: {},
    });
    const result = deduplicatePaidReceipts([oct, octRepeat, nov]);
    expect(result.receipts).toHaveLength(2);
    expect(result.conflicts).toEqual([]);
  });
});
