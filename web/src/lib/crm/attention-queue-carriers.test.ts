import { describe, expect, it } from 'vitest';
import { buildAttentionQueue, type BuildAttentionQueueInput } from './attention-queue';
import type {
  QueueContactRow,
  QueuePolicyCancellationRow,
  QueuePolicyRow,
  QueueReceiptRow,
  QueueRenewalRow,
} from './attention-queue-types';
import { selectUploadScope, type UploadMeta } from './attention-upload-scope';
import { buildCarrierPolicySnapshot, classifyPolicy, snapshotFor } from './carrier-status';

const TODAY = '2026-12-08';

function input(overrides: Partial<BuildAttentionQueueInput> = {}): BuildAttentionQueueInput {
  return {
    today: TODAY,
    uploads: [],
    receipts: [],
    renewals: [],
    policies: [],
    policyPeople: [],
    contacts: [],
    followups: [],
    hasBotEngine: false,
    ...overrides,
  };
}

function policy(overrides: Partial<QueuePolicyRow> = {}): QueuePolicyRow {
  return {
    id: 'pol-1',
    insurer: 'Quálitas',
    policy_number: '1234567890',
    previous_policy_number: null,
    renewal_policy_number: null,
    line: 'autos',
    end_on: '2027-09-01',
    cancelled: false,
    cancel_date: null,
    payment_frequency: 'ANUAL',
    total_premium: 9000,
    ...overrides,
  };
}

function receipt(overrides: Partial<QueueReceiptRow> = {}): QueueReceiptRow {
  return {
    carrier: 'qualitas',
    report_kind: 'pending_receipts',
    policy_number: '1234567890',
    external_folio: '9000000001',
    line: 'autos',
    client_name: 'Cliente Quálitas',
    amount_centavos: 350000,
    currency: 'MXN',
    period_start: '2026-12-01',
    period_end: '2027-01-01',
    channel: 'unknown',
    carrier_status: 'pendiente',
    raw_carrier_status: null,
    paid_on: null,
    cancelled_on: null,
    is_additional_contribution: false,
    observed_at: '2026-12-08T10:00:00Z',
    ...overrides,
  };
}

function renewal(overrides: Partial<QueueRenewalRow> = {}): QueueRenewalRow {
  return {
    carrier: 'qualitas',
    policy_number: '1234567890',
    renewed_policy_number: null,
    line: 'autos',
    client_name: 'Cliente Quálitas',
    vehicle_description: 'SEDAN',
    renewal_status: 'por_renovar',
    rejection_reason: null,
    start_on: null,
    end_on: '2026-12-20',
    payment_frequency: null,
    channel: 'unknown',
    previous_premium_centavos: 900000,
    new_premium_centavos: null,
    observed_at: '2026-12-08T10:00:00Z',
    ...overrides,
  };
}

function cancellation(
  overrides: Partial<QueuePolicyCancellationRow> = {},
): QueuePolicyCancellationRow {
  return {
    carrier: 'qualitas',
    policy_number: '1234567890',
    client_name: 'Cliente Quálitas',
    cancelled_on: '2026-12-01',
    cause_code: 'CANC.AFP',
    cause_text: 'CANCELACION AUTOMATICA POR FALTA DE PAGO',
    premium_centavos: -900000,
    currency: 'MXN',
    observed_at: '2026-12-08T10:00:00Z',
    ...overrides,
  };
}

const contact: QueueContactRow = {
  id: 'c1',
  name: 'Cliente Quálitas',
  phone: '+525512345678',
  wa_id: null,
};
const link = { policy_id: 'pol-1', contact_id: 'c1', role: 'contratante' };

describe('Quálitas in Por atender', () => {
  it('shows overdue and upcoming pending receipts as cobranza (no channel) and never as rejection', () => {
    const q = buildAttentionQueue(
      input({
        receipts: [
          receipt({ external_folio: 'A', period_start: '2026-12-01' }),
          receipt({ external_folio: 'B', period_start: '2026-12-15', policy_number: '5550000001' }),
          receipt({ external_folio: 'C', period_start: '2027-03-01', policy_number: '5550000002' }),
        ],
        policies: [policy()],
        policyPeople: [link],
        contacts: [contact],
      }),
    );
    expect(q.urgent.map((i) => [i.category, i.shortTag, i.graceState])).toEqual([
      ['cobranza', 'Vencido · cancela en 23d', 'in_grace'],
    ]);
    expect(q.next.map((i) => [i.category, i.shortTag])).toEqual([['cobranza', 'Pago en 7d']]);
    expect([...q.urgent, ...q.next].some((i) => i.category === 'rechazo')).toBe(false);
    expect(q.urgent[0]?.contactId).toBe('c1');
  });

  it('still ignores GNP pending receipts with unknown channel', () => {
    const q = buildAttentionQueue(input({ receipts: [receipt({ carrier: 'gnp' })] }));
    expect(q.urgent).toHaveLength(0);
    expect(q.next).toHaveLength(0);
  });

  it('handles renewals: por vencer shows, renovada and no renovada resolve', () => {
    const base = input({ policies: [policy({ end_on: '2026-12-20' })], policyPeople: [link], contacts: [contact] });
    const porVencer = buildAttentionQueue({ ...base, renewals: [renewal()] });
    expect(porVencer.next.map((i) => i.category)).toEqual(['renovacion']);

    const renovada = buildAttentionQueue({
      ...base,
      renewals: [renewal({ renewal_status: 'renovada', renewed_policy_number: '1234567999' })],
    });
    expect([...renovada.urgent, ...renovada.next]).toHaveLength(0);

    const noRenovada = buildAttentionQueue({
      ...base,
      renewals: [renewal({ renewal_status: 'cancelada_no_renovable' })],
    });
    expect(noRenovada.urgent.map((i) => i.category)).toEqual(['cancelacion']);
    expect(noRenovada.next).toHaveLength(0);
  });

  it('does not raise cancellation from a non-renewed report for the previous term', () => {
    const queue = buildAttentionQueue(input({
      policies: [policy()],
      renewals: [renewal({ renewal_status: 'cancelada_no_renovable', end_on: '2026-12-01' })],
    }));
    expect([...queue.urgent, ...queue.next]).toEqual([]);
  });

  it('uses renewal cutoff over upload order when Renovadas and No renovadas disagree for the same cycle', () => {
    const queue = buildAttentionQueue(
      input({
        policies: [policy({ end_on: '2026-12-20' })],
        policyPeople: [link],
        contacts: [contact],
        renewals: [
          renewal({
            renewal_status: 'renovada',
            renewed_policy_number: '1234567999',
            end_on: '2026-12-20',
            source_as_of: '2026-12-15',
            observed_at: '2026-12-15T10:00:00Z',
          }),
          renewal({
            renewal_status: 'cancelada_no_renovable',
            end_on: '2026-12-20',
            source_as_of: '2026-11-26',
            observed_at: '2026-12-16T10:00:00Z',
          }),
        ],
      }),
    );
    expect([...queue.urgent, ...queue.next]).toEqual([]);
  });

  it('shows a policy cancellation as Cancelado with its cause and a positive amount', () => {
    const q = buildAttentionQueue(
      input({
        policyCancellations: [cancellation()],
        policies: [policy()],
        policyPeople: [link],
        contacts: [contact],
      }),
    );
    expect(q.urgent).toHaveLength(1);
    expect(q.urgent[0]).toMatchObject({
      category: 'cancelacion',
      shortTag: 'Cancelado',
      detail: 'Cancelada por falta de pago',
      policyId: 'pol-1',
      contactId: 'c1',
      policyNumber: '1234567890',
    });
    expect(q.urgent[0]?.amountSummary).not.toContain('-');
  });

  it('classifies the policy Estado as Cancelada with the cause', () => {
    const snapshot = buildCarrierPolicySnapshot([], [], [cancellation()]);
    const found = snapshotFor(snapshot, 'Quálitas', '1234567890');
    const c = classifyPolicy({
      policy: policy(),
      receipts: found.receipts,
      renewal: found.renewal,
      cancellation: found.cancellation,
      today: TODAY,
    });
    expect(c).toMatchObject({
      state: 'cancelada',
      reason: 'Cancelada',
      reasonDetail: 'Cancelada por falta de pago',
    });
  });

  it('does not match another insurer with the same number', () => {
    const q = buildAttentionQueue(
      input({
        policyCancellations: [cancellation()],
        policies: [policy({ insurer: 'GNP' })],
        policyPeople: [link],
        contacts: [contact],
      }),
    );
    expect(q.urgent[0]?.policyId).toBeNull();
  });
});

describe('GNP 9-digit vs 14-digit linking', () => {
  it('links an observation with 14 digits to a policy stored with 9 digits (and the reverse)', () => {
    const rcpt = receipt({
      carrier: 'gnp',
      channel: 'bank_debit',
      carrier_status: 'rechazado',
      policy_number: '00000123456789',
    });
    const q = buildAttentionQueue(
      input({
        receipts: [rcpt],
        policies: [policy({ insurer: 'GNP', policy_number: '123456789' })],
        policyPeople: [link],
        contacts: [contact],
      }),
    );
    expect(q.urgent[0]).toMatchObject({ category: 'rechazo', policyId: 'pol-1', contactId: 'c1' });

    const reverse = buildAttentionQueue(
      input({
        receipts: [{ ...rcpt, policy_number: '123456789' }],
        policies: [policy({ insurer: 'GNP', policy_number: '00000123456789' })],
        policyPeople: [link],
        contacts: [contact],
      }),
    );
    expect(reverse.urgent[0]?.policyId).toBe('pol-1');
  });

  it('a payment seen under the other digit form resolves the pending receipt', () => {
    const pending = receipt({
      carrier: 'gnp',
      channel: 'agent_collection',
      policy_number: '123456789',
      period_start: '2026-12-01',
    });
    const paid = receipt({
      carrier: 'gnp',
      report_kind: 'paid_receipts',
      channel: 'agent_collection',
      policy_number: '00000123456789',
      observed_at: '2026-12-09T10:00:00Z',
    });
    const q = buildAttentionQueue(input({ receipts: [pending, paid] }));
    expect(q.urgent).toHaveLength(0);
  });

  it('a renewal under one digit form marks the policy renewed under the other', () => {
    const q = buildAttentionQueue(
      input({
        policies: [
          policy({ insurer: 'GNP', policy_number: '00000123456789', end_on: '2026-12-20' }),
        ],
        renewals: [
          renewal({
            carrier: 'gnp',
            policy_number: '123456789',
            renewal_status: 'renovada',
            renewed_policy_number: '999',
          }),
        ],
      }),
    );
    expect([...q.urgent, ...q.next]).toHaveLength(0);
  });
});

describe('freshness per insurer', () => {
  it('reports each insurer with its own label and staleness', () => {
    const q = buildAttentionQueue(
      input({
        uploads: [
          { carrier: 'gnp', report_kind: 'pending_receipts', uploaded_at: '2026-12-07T10:00:00Z' },
          {
            carrier: 'qualitas',
            report_kind: 'pending_receipts',
            uploaded_at: '2026-11-20T10:00:00Z',
          },
          { carrier: 'qualitas', report_kind: 'renewals', uploaded_at: '2026-11-25T10:00:00Z' },
        ],
      }),
    );
    expect(
      q.freshness.byCarrier.map((c) => [c.label, c.lastUploadAt.slice(0, 10), c.isStale]),
    ).toEqual([
      ['GNP', '2026-12-07', false],
      ['Quálitas', '2026-11-25', true],
    ]);
  });
});

describe('selectUploadScope', () => {
  const up = (id: string, over: Partial<UploadMeta>): UploadMeta => ({
    id,
    carrier: 'gnp',
    report_kind: 'pending_receipts',
    source_report: null,
    uploaded_at: '2026-12-01T00:00:00Z',
    ...over,
  });

  it('ignores issued-policy uploads (the queue reads nothing from them) but counts them as uploads', () => {
    const scope = selectUploadScope(
      [up('iss', { carrier: 'qualitas', report_kind: 'issued_policies' })],
      TODAY,
    );
    expect(scope.receiptUploadIds).toEqual([]);
    expect(scope.renewalUploadIds).toEqual([]);
    expect(scope.cancellationUploadIds).toEqual([]);
    expect(scope.rows).toHaveLength(1);
  });

  it('keeps only the latest upload per (carrier, kind, source report) for snapshots', () => {
    const scope = selectUploadScope(
      [
        up('old', { uploaded_at: '2026-11-01T00:00:00Z' }),
        up('new', { uploaded_at: '2026-12-01T00:00:00Z' }),
        up('q-cobrar', { carrier: 'qualitas', source_report: 'qualitas_por_cobrar' }),
        up('r1', {
          report_kind: 'renewals',
          source_report: 'a',
          uploaded_at: '2026-11-01T00:00:00Z',
        }),
        up('r2', {
          report_kind: 'renewals',
          source_report: 'a',
          uploaded_at: '2026-11-15T00:00:00Z',
        }),
        up('r3', {
          report_kind: 'renewals',
          source_report: 'b',
          uploaded_at: '2026-10-15T00:00:00Z',
        }),
      ],
      TODAY,
    );
    expect([...scope.receiptUploadIds].sort()).toEqual(['new', 'q-cobrar']);
    expect([...scope.renewalUploadIds].sort()).toEqual(['r2', 'r3']);
  });

  it('ignores rolled-back uploads, so the previous upload becomes the snapshot again', () => {
    const scope = selectUploadScope(
      [
        up('older', { uploaded_at: '2026-11-01T00:00:00Z' }),
        up('rolled', {
          uploaded_at: '2026-12-01T00:00:00Z',
          rolled_back_at: '2026-12-02T00:00:00Z',
        }),
      ],
      TODAY,
    );
    expect(scope.receiptUploadIds).toEqual(['older']);
    expect(scope.rows).toHaveLength(1);
  });

  it('reads event reports only inside the 120-day window and routes policy cancellations', () => {
    const scope = selectUploadScope(
      [
        up('paid-in', { report_kind: 'paid_receipts', uploaded_at: '2026-10-01T00:00:00Z' }),
        up('paid-out', { report_kind: 'paid_receipts', uploaded_at: '2026-06-01T00:00:00Z' }),
        up('canc-in', { report_kind: 'cancelled_receipts', uploaded_at: '2026-12-01T00:00:00Z' }),
        up('pol-canc', {
          carrier: 'qualitas',
          report_kind: 'policy_cancellations',
          uploaded_at: '2026-11-01T00:00:00Z',
        }),
        up('pol-canc-old', {
          carrier: 'qualitas',
          report_kind: 'policy_cancellations',
          uploaded_at: '2026-05-01T00:00:00Z',
        }),
      ],
      TODAY,
    );
    expect([...scope.receiptUploadIds].sort()).toEqual(['canc-in', 'paid-in']);
    expect(scope.cancellationUploadIds).toEqual(['pol-canc']);
  });
});
