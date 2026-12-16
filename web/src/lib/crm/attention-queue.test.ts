import { describe, expect, it } from 'vitest';
import {
  buildAttentionQueue,
  type BuildAttentionQueueInput,
  type QueueContactRow,
  type QueueFollowupRow,
  type QueuePolicyPersonRow,
  type QueuePolicyRow,
  type QueueReceiptRow,
  type QueueRenewalRow,
  type QueueUploadRow,
} from './attention-queue';
import { addCalendarDays } from './carrier-status';

const TODAY = '2026-12-08';

function baseInput(overrides: Partial<BuildAttentionQueueInput> = {}): BuildAttentionQueueInput {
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

function makeContact(
  id: string,
  name: string,
  phone: string | null = '+525512345678',
): QueueContactRow {
  return { id, name, phone, wa_id: null };
}

function makePolicy(overrides: Partial<QueuePolicyRow> = {}): QueuePolicyRow {
  return {
    id: 'pol-1',
    insurer: 'GNP',
    policy_number: '00001000000001',
    previous_policy_number: null,
    renewal_policy_number: null,
    line: 'autos',
    end_on: '2027-06-01',
    cancelled: false,
    cancel_date: null,
    payment_frequency: 'ANUAL',
    total_premium: 12000,
    ...overrides,
  };
}

function makeLink(policyId: string, contactId: string): QueuePolicyPersonRow {
  return { policy_id: policyId, contact_id: contactId, role: 'contratante' };
}

function makeReceipt(overrides: Partial<QueueReceiptRow> = {}): QueueReceiptRow {
  return {
    carrier: 'gnp',
    report_kind: 'pending_receipts',
    policy_number: '00001000000001',
    external_folio: '100000000001',
    line: 'autos',
    client_name: 'Cliente Demo Uno',
    amount_centavos: 450000,
    currency: 'MXN',
    period_start: '2026-12-05',
    period_end: '2027-01-05',
    channel: 'bank_debit',
    carrier_status: 'pendiente',
    raw_carrier_status: 'PENDIENTE',
    paid_on: null,
    cancelled_on: null,
    is_additional_contribution: false,
    observed_at: '2026-12-08T10:00:00Z',
    ...overrides,
  };
}

function makeRenewal(overrides: Partial<QueueRenewalRow> = {}): QueueRenewalRow {
  return {
    carrier: 'gnp',
    policy_number: '00001000000001',
    renewed_policy_number: null,
    line: 'autos',
    client_name: 'Cliente Demo Uno',
    vehicle_description: 'SEDAN 2024',
    renewal_status: 'por_renovar',
    rejection_reason: null,
    start_on: '2025-12-11',
    end_on: '2026-12-11',
    payment_frequency: 'ANUAL',
    channel: 'bank_debit',
    previous_premium_centavos: 1100000,
    new_premium_centavos: 1250000,
    observed_at: '2026-12-08T10:00:00Z',
    ...overrides,
  };
}

describe('Momento 2 attention queue builder', () => {
  it('removes only the cancellation alert when its policy is manually confirmed cancelled', () => {
    const input = baseInput({
      contacts: [makeContact('c1', 'Cliente', '5511111111')],
      policies: [makePolicy({ id: 'p1', cancelled: true })],
      policyPeople: [makeLink('p1', 'c1')],
      receipts: [makeReceipt({ report_kind: 'cancelled_receipts', carrier_status: 'cancelado' })],
      hasBotEngine: true,
      botCases: [
        {
          conversationId: 'conv',
          contactId: 'c1',
          clientName: 'Cliente',
          phone: '5511111111',
          reason: 'te_busca',
          since: '2026-12-08T09:00:00Z',
        },
      ],
    });
    const confirmed = buildAttentionQueue(input);
    expect(confirmed.urgent.map((item) => item.category)).toEqual(['bot']);
    const reversed = buildAttentionQueue({
      ...input,
      policies: [makePolicy({ id: 'p1', cancelled: false })],
    });
    expect(reversed.urgent.map((item) => item.category)).toContain('cancelacion');
  });

  it('places bank rejections, cancellations, <=7d renewals, <=3d manual collection, and bot cases in Hito 1 (urgent)', () => {
    const contacts = [
      makeContact('c1', 'Persona Rechazo', '5511111111'),
      makeContact('c2', 'Persona Cancelada', '+525522222222'),
      makeContact('c3', 'Persona Renueva Pronto', null),
      makeContact('c4', 'Persona Cobranza Vencida', '+525544444444'),
    ];
    const policies = [
      makePolicy({ id: 'p1', policy_number: '00001000000001' }),
      makePolicy({ id: 'p2', policy_number: '00001000000002' }),
      makePolicy({ id: 'p3', policy_number: '00001000000003', end_on: addCalendarDays(TODAY, 3) }),
      makePolicy({ id: 'p4', policy_number: '00001000000004' }),
    ];
    const policyPeople = [
      makeLink('p1', 'c1'),
      makeLink('p2', 'c2'),
      makeLink('p3', 'c3'),
      makeLink('p4', 'c4'),
    ];
    const receipts = [
      makeReceipt({
        policy_number: '00001000000001',
        external_folio: '200000000001',
        channel: 'bank_debit',
        carrier_status: 'rechazado',
      }),
      makeReceipt({
        policy_number: '00001000000002',
        external_folio: '200000000002',
        report_kind: 'cancelled_receipts',
        carrier_status: 'cancelado',
        cancelled_on: '2026-12-06',
      }),
      makeReceipt({
        policy_number: '00001000000004',
        external_folio: '200000000004',
        channel: 'agent_collection',
        carrier_status: 'pendiente_exigible',
        period_start: addCalendarDays(TODAY, -4),
      }),
    ];

    const queue = buildAttentionQueue(
      baseInput({
        contacts,
        policies,
        policyPeople,
        receipts,
        hasBotEngine: true,
        botCases: [
          {
            conversationId: 'conv-1',
            contactId: 'c1',
            clientName: 'Persona Bot',
            phone: '+525599999999',
            reason: 'te_busca',
            since: '2026-12-08T09:00:00Z',
          },
        ],
      }),
    );

    // Order inside Urgentes: sin cobertura / cancelación reportada first, then overdue still-covered
    // (soonest to cancel first), then renewals and bot cases.
    expect(queue.urgent.map((item) => item.category)).toEqual([
      'cancelacion',
      'cobranza',
      'rechazo',
      'renovacion',
      'bot',
    ]);
    expect(queue.urgent[0]?.shortTag).toBe('Cancelado');
    expect(queue.urgent[1]).toMatchObject({
      shortTag: 'Vencido · cancela en 26d',
      tone: 'red',
      graceState: 'in_grace',
      graceDaysLeft: 26,
      suggestedSnoozeDays: 2,
    });
    expect(queue.urgent[2]).toMatchObject({
      shortTag: 'Cobro Rechazado · cancela en 27d',
      tone: 'red',
      graceState: 'in_grace',
      graceDaysLeft: 27,
      suggestedSnoozeDays: 2,
      phone: '+525511111111',
      waDigits: '525511111111',
    });
    expect(queue.urgent[2]?.policySummary).toContain('1000000001');
    expect(queue.urgent[2]?.policySummary).not.toContain('00001000000001');
    expect(queue.urgent[3]).toMatchObject({
      shortTag: 'Renueva en 3d',
      suggestedSnoozeDays: 3,
      phone: null,
      waDigits: null,
    });
    expect(queue.urgent[4]).toMatchObject({
      shortTag: 'Te busca',
      conversationId: 'conv-1',
    });
    expect(queue.counts).toEqual({ urgent: 5, next: 0, contacted: 0, done: 0 });
  });

  it('orders sin cobertura and reported cancellations above overdue still-covered receipts inside Urgentes', () => {
    const queue = buildAttentionQueue(
      baseInput({
        contacts: [
          makeContact('c1', 'Sin cobertura'),
          makeContact('c2', 'Cancelada'),
          makeContact('c3', 'Cancela pronto'),
          makeContact('c4', 'Cancela después'),
          makeContact('c5', 'Renovación'),
        ],
        policies: [
          makePolicy({ id: 'p1', policy_number: '00001000000091' }),
          makePolicy({ id: 'p2', policy_number: '00001000000092' }),
          makePolicy({ id: 'p3', policy_number: '00001000000093' }),
          makePolicy({ id: 'p4', policy_number: '00001000000094' }),
          makePolicy({ id: 'p5', policy_number: '00001000000095', end_on: addCalendarDays(TODAY, 3) }),
        ],
        policyPeople: [
          makeLink('p1', 'c1'),
          makeLink('p2', 'c2'),
          makeLink('p3', 'c3'),
          makeLink('p4', 'c4'),
          makeLink('p5', 'c5'),
        ],
        receipts: [
          makeReceipt({
            policy_number: '00001000000091',
            external_folio: '900000000001',
            channel: 'agent_collection',
            carrier_status: 'pendiente_exigible',
            period_start: addCalendarDays(TODAY, -35),
          }),
          makeReceipt({
            policy_number: '00001000000092',
            external_folio: '900000000002',
            report_kind: 'cancelled_receipts',
            carrier_status: 'cancelado',
          }),
          makeReceipt({
            policy_number: '00001000000093',
            external_folio: '900000000003',
            channel: 'agent_collection',
            carrier_status: 'pendiente_exigible',
            period_start: addCalendarDays(TODAY, -25),
          }),
          makeReceipt({
            policy_number: '00001000000094',
            external_folio: '900000000004',
            channel: 'bank_debit',
            carrier_status: 'rechazado',
            period_start: addCalendarDays(TODAY, -10),
          }),
        ],
      }),
    );

    expect(queue.urgent.map((i) => [i.clientName, i.shortTag, i.tone])).toEqual([
      ['Cancelada', 'Cancelado', 'red'],
      ['Sin cobertura', 'Sin cobertura · 35d', 'red'],
      ['Cancela pronto', 'Vencido · cancela en 5d', 'red'],
      ['Cancela después', 'Cobro Rechazado · cancela en 20d', 'red'],
      ['Renovación', 'Renueva en 3d', 'red'],
    ]);
  });

  it('omits bot cases completely when hasBotEngine is false', () => {
    const queue = buildAttentionQueue(
      baseInput({
        hasBotEngine: false,
        botCases: [
          {
            conversationId: 'conv-1',
            contactId: null,
            clientName: 'Persona Bot',
            phone: '+525599999999',
            reason: 'te_busca',
            since: '2026-12-08T09:00:00Z',
          },
        ],
      }),
    );
    expect(queue.urgent).toEqual([]);
    expect(queue.hasBotEngine).toBe(false);
  });

  it('places 8..45d renewals (with premium metadata) and 4..15d manual collection in Hito 2 (next)', () => {
    const contacts = [
      makeContact('c1', 'Persona Renueva 20d'),
      makeContact('c2', 'Persona Pago 9d'),
    ];
    const policies = [
      makePolicy({ id: 'p1', policy_number: '00001000000010', end_on: addCalendarDays(TODAY, 20) }),
      makePolicy({ id: 'p2', policy_number: '00001000000011', end_on: '2027-06-01' }),
    ];
    const policyPeople = [makeLink('p1', 'c1'), makeLink('p2', 'c2')];
    const renewals = [
      makeRenewal({
        policy_number: '00001000000010',
        end_on: addCalendarDays(TODAY, 20),
        previous_premium_centavos: 950000,
        new_premium_centavos: 1020000,
      }),
    ];
    const receipts = [
      makeReceipt({
        policy_number: '00001000000011',
        external_folio: '200000000011',
        channel: 'agent_collection',
        carrier_status: 'pendiente',
        period_start: addCalendarDays(TODAY, 9),
      }),
    ];

    const queue = buildAttentionQueue(
      baseInput({ contacts, policies, policyPeople, renewals, receipts }),
    );
    expect(queue.urgent).toEqual([]);
    expect(queue.next.map((i) => ({ tag: i.shortTag, days: i.daysUntil }))).toEqual([
      { tag: 'Pago en 9d', days: 9 },
      { tag: 'Renueva en 20d', days: 20 },
    ]);
    expect(queue.next[1]).toMatchObject({
      category: 'renovacion',
      tone: 'amber',
      suggestedSnoozeDays: 7,
      previousPremiumCentavos: 950000,
      newPremiumCentavos: 1020000,
      renewalStatus: 'por_renovar',
    });
  });

  it('excludes silent bank_debit + pendiente and is_additional_contribution receipts completely', () => {
    const contacts = [makeContact('c1', 'Cliente Domiciliado')];
    const policies = [
      makePolicy({ id: 'p1', policy_number: '00001000000020', end_on: '2027-08-01' }),
    ];
    const policyPeople = [makeLink('p1', 'c1')];
    const receipts = [
      makeReceipt({
        policy_number: '00001000000020',
        external_folio: '200000000020',
        channel: 'bank_debit',
        carrier_status: 'pendiente',
        period_start: addCalendarDays(TODAY, -2),
      }),
      makeReceipt({
        policy_number: '00001000000020',
        external_folio: '200000000021',
        channel: 'agent_collection',
        carrier_status: 'pendiente_exigible',
        period_start: addCalendarDays(TODAY, -5),
        is_additional_contribution: true,
      }),
    ];

    const queue = buildAttentionQueue(baseInput({ contacts, policies, policyPeople, receipts }));
    expect(queue.urgent).toEqual([]);
    expect(queue.next).toEqual([]);
    expect(queue.done).toEqual([]);
  });

  it('drops items automatically once confirmed paid or renewed, and does not emit cancellation when active pending exists', () => {
    const contacts = [makeContact('c1', 'Cliente Pagado'), makeContact('c2', 'Cliente Renovado')];
    const policies = [
      makePolicy({ id: 'p1', policy_number: '00001000000030', end_on: '2027-08-01' }),
      makePolicy({ id: 'p2', policy_number: '00001000000031', end_on: addCalendarDays(TODAY, 2) }),
    ];
    const policyPeople = [makeLink('p1', 'c1'), makeLink('p2', 'c2')];
    const receipts = [
      makeReceipt({
        policy_number: '00001000000030',
        external_folio: '200000000030',
        report_kind: 'pending_receipts',
        channel: 'bank_debit',
        carrier_status: 'rechazado',
        observed_at: '2026-12-02T10:00:00Z',
      }),
      makeReceipt({
        policy_number: '00001000000030',
        external_folio: '200000000030',
        report_kind: 'paid_receipts',
        carrier_status: 'pagado',
        paid_on: '2026-12-06',
        observed_at: '2026-12-07T10:00:00Z',
      }),
      // Cancelled receipt on p1 alongside an active domiciled pending receipt -> no cancellation alert
      makeReceipt({
        policy_number: '00001000000030',
        external_folio: '200000000031',
        report_kind: 'cancelled_receipts',
        carrier_status: 'cancelado',
        observed_at: '2026-12-07T10:00:00Z',
      }),
      makeReceipt({
        policy_number: '00001000000030',
        external_folio: '200000000032',
        report_kind: 'pending_receipts',
        channel: 'bank_debit',
        carrier_status: 'pendiente',
        observed_at: '2026-12-07T10:00:00Z',
      }),
    ];
    const renewals = [
      makeRenewal({
        policy_number: '00001000000031',
        end_on: addCalendarDays(TODAY, 2),
        renewal_status: 'renovada',
        renewed_policy_number: '00009000000031',
      }),
    ];

    const queue = buildAttentionQueue(
      baseInput({ contacts, policies, policyPeople, receipts, renewals }),
    );
    expect(queue.urgent).toEqual([]);
    expect(queue.next).toEqual([]);
  });

  it('moves snoozed items to Hito 3 (done) and re-escalates on newer rejection or crossing into <=7d', () => {
    const contacts = [
      makeContact('c1', 'Snoozed OK'),
      makeContact('c2', 'New Rejection Escalates'),
      makeContact('c3', 'Crossed 7d Escalates'),
    ];
    const endCrossed = addCalendarDays(TODAY, 6);
    const endSnoozed = addCalendarDays(TODAY, 15);
    const policies = [
      makePolicy({ id: 'p1', policy_number: '00001000000041', end_on: endSnoozed }),
      makePolicy({ id: 'p2', policy_number: '00001000000042', end_on: '2027-08-01' }),
      makePolicy({ id: 'p3', policy_number: '00001000000043', end_on: endCrossed }),
    ];
    const policyPeople = [makeLink('p1', 'c1'), makeLink('p2', 'c2'), makeLink('p3', 'c3')];
    const receipts = [
      makeReceipt({
        policy_number: '00001000000042',
        external_folio: '200000000042',
        channel: 'bank_debit',
        carrier_status: 'rechazado',
        observed_at: '2026-12-08T15:00:00Z', // newer than contacted_at!
      }),
    ];
    const followups: QueueFollowupRow[] = [
      {
        item_key: `renovacion:00001000000041:${endSnoozed}`,
        contact_id: 'c1',
        policy_id: 'p1',
        reason: 'renovacion',
        contacted_at: '2026-12-06T12:00:00Z',
        snooze_until: addCalendarDays(TODAY, 4),
        undone_at: null,
      },
      {
        item_key: 'rechazo:00001000000042:200000000042',
        contact_id: 'c2',
        policy_id: 'p2',
        reason: 'rechazo',
        contacted_at: '2026-12-07T12:00:00Z',
        snooze_until: addCalendarDays(TODAY, 2),
        undone_at: null,
      },
      {
        item_key: `renovacion:00001000000043:${endCrossed}`,
        contact_id: 'c3',
        policy_id: 'p3',
        reason: 'renovacion',
        // Contacted 5 days ago when endCrossed was 11 days away (> 7d); now 6 days away (<= 7d)!
        contacted_at: '2026-12-03T18:00:00Z',
        snooze_until: addCalendarDays(TODAY, 2),
        undone_at: null,
      },
    ];

    const queue = buildAttentionQueue(
      baseInput({ contacts, policies, policyPeople, receipts, followups }),
    );
    expect(queue.done.map((i) => i.clientName)).toEqual(['Snoozed OK']);
    expect(queue.done[0]).toMatchObject({ milestone: 'done', tone: 'green' });
    expect(queue.urgent.map((i) => i.clientName)).toEqual([
      'New Rejection Escalates',
      'Crossed 7d Escalates',
    ]);
  });

  it('tracks upload freshness and marks uploads older than 7 days as stale', () => {
    const staleUploads: QueueUploadRow[] = [
      { carrier: 'gnp', report_kind: 'pending_receipts', uploaded_at: '2026-11-30T18:00:00Z' },
      { carrier: 'gnp', report_kind: 'renewals', uploaded_at: '2026-11-28T18:00:00Z' },
    ];
    const staleQueue = buildAttentionQueue(baseInput({ uploads: staleUploads }));
    expect(staleQueue.freshness).toMatchObject({
      lastUploadAt: '2026-11-30T18:00:00Z',
      byCarrier: [
        {
          carrier: 'gnp',
          label: 'GNP',
          lastUploadAt: '2026-11-30T18:00:00Z',
          daysSinceLastUpload: 8,
          isStale: true,
        },
      ],
      uploadsByKind: {
        pending_receipts: '2026-11-30T18:00:00Z',
        renewals: '2026-11-28T18:00:00Z',
      },
      daysSinceLastUpload: 8,
      isStale: true,
      hasAnyUpload: true,
    });

    const freshQueue = buildAttentionQueue(
      baseInput({
        uploads: [
          { carrier: 'gnp', report_kind: 'pending_receipts', uploaded_at: '2026-12-05T18:00:00Z' },
        ],
      }),
    );
    expect(freshQueue.freshness.daysSinceLastUpload).toBe(3);
    expect(freshQueue.freshness.isStale).toBe(false);
  });

  it('tracks contactado per pending receipt independently on the same policy without fixed expiration', () => {
    const contacts = [makeContact('c1', 'Ana López')];
    const policies = [makePolicy({ id: 'p1', policy_number: '00001000000050' })];
    const policyPeople = [makeLink('p1', 'c1')];
    const receipts = [
      makeReceipt({
        policy_number: '00001000000050',
        external_folio: '300000000001',
        channel: 'bank_debit',
        carrier_status: 'rechazado',
        amount_centavos: 218000,
        observed_at: '2026-12-01T10:00:00Z',
      }),
      makeReceipt({
        policy_number: '00001000000050',
        external_folio: '300000000002',
        channel: 'bank_debit',
        carrier_status: 'rechazado',
        amount_centavos: 195000,
        observed_at: '2026-12-01T10:00:00Z',
      }),
    ];
    const followups: QueueFollowupRow[] = [
      {
        item_key: 'rechazo:00001000000050:300000000001',
        contact_id: 'c1',
        policy_id: 'p1',
        reason: 'rechazo',
        status: 'contactado',
        contacted_at: '2026-12-02T12:00:00Z',
        resolved_at: null,
        snooze_until: null,
        undone_at: null,
      },
    ];

    // Even 90 days later, receipt 1 stays in Contactados while receipt 2 remains pending in Urgentes.
    const queue = buildAttentionQueue(
      baseInput({
        today: addCalendarDays(TODAY, 90),
        contacts,
        policies,
        policyPeople,
        receipts,
        followups,
      }),
    );

    expect(queue.contacted).toHaveLength(1);
    expect(queue.contacted[0]).toMatchObject({
      itemKey: 'rechazo:00001000000050:300000000001',
      milestone: 'contacted',
      baseMilestone: 'urgent',
      followupStatus: 'contactado',
      tone: 'blue',
      shortTag: 'Cobro Rechazado · sin cobertura',
      graceState: 'grace_expired',
      externalFolio: '300000000001',
    });
    expect(queue.urgent).toHaveLength(1);
    expect(queue.urgent[0]).toMatchObject({
      itemKey: 'rechazo:00001000000050:300000000002',
      milestone: 'urgent',
      followupStatus: 'pendiente',
      tone: 'red',
      externalFolio: '300000000002',
    });
    expect(queue.counts).toEqual({ urgent: 1, next: 0, contacted: 1, done: 0 });
  });

  it('removes a contactado item automatically once a carrier report confirms payment', () => {
    const contacts = [makeContact('c1', 'Ana López')];
    const policies = [makePolicy({ id: 'p1', policy_number: '00001000000051' })];
    const policyPeople = [makeLink('p1', 'c1')];
    const receipts = [
      makeReceipt({
        policy_number: '00001000000051',
        external_folio: '300000000010',
        report_kind: 'pending_receipts',
        channel: 'bank_debit',
        carrier_status: 'rechazado',
        observed_at: '2026-12-01T10:00:00Z',
      }),
      makeReceipt({
        policy_number: '00001000000051',
        external_folio: '300000000010',
        report_kind: 'paid_receipts',
        carrier_status: 'pagado',
        paid_on: '2026-12-07',
        observed_at: '2026-12-08T10:00:00Z',
      }),
    ];
    const followups: QueueFollowupRow[] = [
      {
        item_key: 'rechazo:00001000000051:300000000010',
        contact_id: 'c1',
        policy_id: 'p1',
        reason: 'rechazo',
        status: 'contactado',
        contacted_at: '2026-12-02T12:00:00Z',
        resolved_at: null,
        snooze_until: null,
        undone_at: null,
      },
    ];

    const queue = buildAttentionQueue(
      baseInput({ contacts, policies, policyPeople, receipts, followups }),
    );
    expect(queue.urgent).toEqual([]);
    expect(queue.contacted).toEqual([]);
    expect(queue.done).toEqual([]);
  });

  it('handles manual atendido with resolved_at anchor and preserves legacy atendido rows', () => {
    const contacts = [makeContact('c1', 'Manual Atendido'), makeContact('c2', 'Re-escalado')];
    const policies = [
      makePolicy({ id: 'p1', policy_number: '00001000000061' }),
      makePolicy({ id: 'p2', policy_number: '00001000000062' }),
    ];
    const policyPeople = [makeLink('p1', 'c1'), makeLink('p2', 'c2')];
    const receipts = [
      makeReceipt({
        policy_number: '00001000000061',
        external_folio: '300000000061',
        channel: 'bank_debit',
        carrier_status: 'rechazado',
        observed_at: '2026-12-07T10:00:00Z', // observed after contacted_at but BEFORE resolved_at
      }),
      makeReceipt({
        policy_number: '00001000000062',
        external_folio: '300000000062',
        channel: 'bank_debit',
        carrier_status: 'rechazado',
        observed_at: '2026-12-08T18:00:00Z', // newer than resolved_at -> re-escalates
      }),
    ];
    const followups: QueueFollowupRow[] = [
      {
        item_key: 'rechazo:00001000000061:300000000061',
        contact_id: 'c1',
        policy_id: 'p1',
        reason: 'rechazo',
        status: 'atendido',
        contacted_at: '2026-12-05T12:00:00Z',
        resolved_at: '2026-12-08T09:00:00Z',
        snooze_until: null,
        undone_at: null,
      },
      {
        item_key: 'rechazo:00001000000062:300000000062',
        contact_id: 'c2',
        policy_id: 'p2',
        reason: 'rechazo',
        status: 'atendido',
        contacted_at: '2026-12-05T12:00:00Z',
        resolved_at: '2026-12-08T09:00:00Z',
        snooze_until: null,
        undone_at: null,
      },
    ];

    const queue = buildAttentionQueue(
      baseInput({ contacts, policies, policyPeople, receipts, followups }),
    );
    expect(queue.done.map((i) => i.clientName)).toEqual(['Manual Atendido']);
    expect(queue.done[0]).toMatchObject({ followupStatus: 'atendido', tone: 'green' });
    expect(queue.urgent.map((i) => i.clientName)).toEqual(['Re-escalado']);
  });
});
