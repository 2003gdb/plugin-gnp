import { describe, expect, it } from 'vitest';
import {
  buildCarrierPolicySnapshot,
  isAgentCollection,
  snapshotFor,
  type RenewalObservationSummary,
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
