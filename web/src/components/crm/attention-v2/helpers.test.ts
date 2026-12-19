import { describe, expect, it } from 'vitest';
import { selectWhatsAppTemplate } from '@/lib/whatsapp/message-template';
import type { AttentionQueue, AttentionTaskItem } from '@/lib/crm/attention-queue';
import {
  applyFollowupStatus,
  buildWhatsAppMessage,
  buildWhatsAppUrl,
  computeUrgentProgress,
  duplicateReceiptKeys,
  firstNameOf,
  groupQueueEntries,
  markCelebrationFired,
  originalReasonLabel,
  pendingItemDetail,
  shouldTriggerCelebration,
  subFilterTabs,
  summaryRowFromTask,
  toQueueEntries,
  type StorageLike,
} from './helpers';

function makeTask(overrides: Partial<AttentionTaskItem> = {}): AttentionTaskItem {
  return {
    itemKey: 'rechazo:POL-1:FOL-1',
    milestone: 'urgent',
    baseMilestone: 'urgent',
    followupStatus: 'pendiente',
    category: 'rechazo',
    contactId: '0193b2c4-0000-7000-8000-000000000001',
    policyId: '0193b2c4-0000-7000-8000-000000000002',
    policyNumber: 'POL-1',
    externalFolio: 'FOL-1',
    clientName: 'Sofía Mendoza Ruiz',
    phone: '+525512345678',
    waDigits: '525512345678',
    shortTag: 'Rechazo',
    tone: 'red',
    policySummary: 'GNP · Autos · POL-1',
    amountSummary: '$2,180.00',
    suggestedSnoozeDays: 2,
    contactedAt: null,
    resolvedAt: null,
    snoozeUntil: null,
    daysUntil: -2,
    ...overrides,
  };
}

function makeMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
  };
}

describe('Momento 2 sub-filter tabs and grouping', () => {
  it('hides Chats when hasBotEngine is false and includes it when true', () => {
    expect(subFilterTabs(false).map((t) => t.id)).toEqual([
      'rechazo',
      'renovacion',
      'cobranza',
      'cancelacion',
    ]);
    expect(subFilterTabs(true).map((t) => t.id)).toEqual([
      'rechazo',
      'renovacion',
      'cobranza',
      'cancelacion',
      'bot',
    ]);
  });

  it('groups entries into urgent, next, contacted, and done and respects sub-filters', () => {
    const queue: AttentionQueue = {
      urgent: [
        makeTask({ itemKey: 'r1', category: 'rechazo' }),
        makeTask({ itemKey: 'c1', category: 'cancelacion', shortTag: 'Cancelado' }),
      ],
      next: [
        makeTask({
          itemKey: 'n1',
          milestone: 'next',
          baseMilestone: 'next',
          category: 'renovacion',
          tone: 'amber',
          shortTag: 'Renueva en 16d',
        }),
      ],
      contacted: [
        makeTask({
          itemKey: 'ct1',
          milestone: 'contacted',
          baseMilestone: 'urgent',
          followupStatus: 'contactado',
          category: 'rechazo',
          tone: 'blue',
          shortTag: 'Rechazo',
          contactedAt: '2026-12-08T10:00:00Z',
        }),
      ],
      done: [
        makeTask({
          itemKey: 'd1',
          milestone: 'done',
          baseMilestone: 'next',
          followupStatus: 'atendido',
          category: 'cobranza',
          tone: 'green',
          contactedAt: '2026-12-08T10:00:00Z',
          resolvedAt: '2026-12-08T11:00:00Z',
        }),
      ],
      freshness: {
        lastUploadAt: '2026-12-08T09:00:00Z',
        byCarrier: [],
        uploadsByKind: {},
        daysSinceLastUpload: 0,
        isStale: false,
        hasAnyUpload: true,
        reportChecklist: [],
      },
      counts: { urgent: 2, next: 1, contacted: 1, done: 1 },
      hasBotEngine: false,
    };

    const entries = toQueueEntries(queue);
    const allGrouped = groupQueueEntries(entries, 'all');
    expect(allGrouped.cancelled).toHaveLength(1);
    expect(allGrouped.urgent).toHaveLength(1);
    expect(allGrouped.next).toHaveLength(1);
    expect(allGrouped.contacted).toHaveLength(1);
    expect(allGrouped.done).toHaveLength(1);

    const rechazoOnly = groupQueueEntries(entries, 'rechazo');
    expect(rechazoOnly.cancelled).toHaveLength(0);
    expect(rechazoOnly.urgent.map((e) => e.item.itemKey)).toEqual(['r1']);
    expect(rechazoOnly.contacted.map((e) => e.item.itemKey)).toEqual(['ct1']);
    expect(rechazoOnly.next).toHaveLength(0);
    expect(rechazoOnly.done).toHaveLength(0);
  });

  it('places reported cancellations and past-grace receipts in cancelled while keeping overdue still-covered in urgent', () => {
    const entries = [
      {
        item: makeTask({
          itemKey: 'c-cancel',
          category: 'cancelacion',
          shortTag: 'Cancelado',
        }),
        origin: 'urgent' as const,
        status: 'pendiente' as const,
      },
      {
        item: makeTask({
          itemKey: 'c-lapsed',
          category: 'cobranza',
          shortTag: 'Sin cobertura · 35d',
          graceState: 'grace_expired',
        }),
        origin: 'urgent' as const,
        status: 'pendiente' as const,
      },
      {
        item: makeTask({
          itemKey: 'u-grace',
          category: 'cobranza',
          shortTag: 'Vencido · cancela en 12d',
          graceState: 'in_grace',
          graceDaysLeft: 12,
        }),
        origin: 'urgent' as const,
        status: 'pendiente' as const,
      },
    ];
    const grouped = groupQueueEntries(entries, 'all');
    expect(grouped.cancelled.map((e) => e.item.itemKey)).toEqual(['c-cancel', 'c-lapsed']);
    expect(grouped.urgent.map((e) => e.item.itemKey)).toEqual(['u-grace']);
  });

  it('syncs status transitions across pending, contactado, and atendido while keeping original milestone and reason', () => {
    const initial = [
      {
        item: makeTask({ itemKey: 'r1', shortTag: 'Rechazo' }),
        origin: 'urgent' as const,
        status: 'pendiente' as const,
      },
      {
        item: makeTask({ itemKey: 'r2', externalFolio: 'FOL-2', shortTag: 'Rechazo' }),
        origin: 'urgent' as const,
        status: 'pendiente' as const,
      },
    ];

    const contacted = applyFollowupStatus(initial, {
      itemKey: 'r1',
      status: 'contactado',
      contactedAt: '2026-12-10T10:00:00Z',
    });
    expect(groupQueueEntries(contacted, 'all').contacted.map((e) => e.item.itemKey)).toEqual([
      'r1',
    ]);
    expect(groupQueueEntries(contacted, 'all').urgent.map((e) => e.item.itemKey)).toEqual(['r2']);
    expect(contacted[0]?.item.shortTag).toBe('Rechazo');
    expect(contacted[0]?.item.tone).toBe('blue');

    const attended = applyFollowupStatus(contacted, {
      itemKey: 'r1',
      status: 'atendido',
      resolvedAt: '2026-12-10T12:00:00Z',
    });
    expect(groupQueueEntries(attended, 'all').done.map((e) => e.item.itemKey)).toEqual(['r1']);
    expect(groupQueueEntries(attended, 'all').contacted).toHaveLength(0);

    const reopened = applyFollowupStatus(attended, {
      itemKey: 'r1',
      status: 'pendiente',
      contactedAt: null,
      resolvedAt: null,
    });
    expect(groupQueueEntries(reopened, 'all').urgent.map((e) => e.item.itemKey)).toEqual([
      'r1',
      'r2',
    ]);
  });

  it('computes Hito 1 progress strictly over urgent-origin items including contactado and atendido', () => {
    const entries = [
      {
        item: makeTask({ itemKey: 'u1' }),
        origin: 'urgent' as const,
        status: 'contactado' as const,
      },
      {
        item: makeTask({ itemKey: 'u2' }),
        origin: 'urgent' as const,
        status: 'pendiente' as const,
      },
      {
        item: makeTask({ itemKey: 'u3' }),
        origin: 'urgent' as const,
        status: 'pendiente' as const,
      },
      {
        item: makeTask({ itemKey: 'n1', milestone: 'next', baseMilestone: 'next' }),
        origin: 'next' as const,
        status: 'atendido' as const,
      },
    ];
    expect(computeUrgentProgress(entries)).toEqual({
      completed: 1,
      total: 3,
      percent: 33,
      urgentPending: 2,
      isComplete: false,
    });

    const allHandled = entries.map((e) =>
      e.origin === 'urgent' ? { ...e, status: 'contactado' as const } : e,
    );
    expect(computeUrgentProgress(allHandled)).toEqual({
      completed: 3,
      total: 3,
      percent: 100,
      urgentPending: 0,
      isComplete: true,
    });
  });

  it('formats original reason labels and identifies duplicate receipts on the same policy', () => {
    expect(originalReasonLabel(makeTask({ category: 'rechazo', shortTag: 'Rechazo' }))).toBe(
      'Cobro Rechazado',
    );
    expect(
      originalReasonLabel(
        makeTask({ category: 'rechazo', shortTag: 'Cobro Rechazado · cancela en 12d' }),
      ),
    ).toBe('Cobro Rechazado · cancela en 12d');
    expect(
      originalReasonLabel(
        makeTask({ category: 'cobranza', shortTag: 'Vencido · cancela en 12d' }),
      ),
    ).toBe('Vencido · cancela en 12d');
    expect(
      originalReasonLabel(makeTask({ category: 'cobranza', shortTag: 'Sin cobertura · 35d' })),
    ).toBe('Sin cobertura · 35d');
    expect(originalReasonLabel(makeTask({ category: 'cancelacion', shortTag: 'Cancelado' }))).toBe(
      'Cancelada',
    );
    expect(
      originalReasonLabel(makeTask({ category: 'renovacion', shortTag: 'Renueva en 3d' })),
    ).toBe('Renueva en 3d');
    expect(originalReasonLabel(makeTask({ category: 'renovacion', shortTag: 'Vencida 2d' }))).toBe(
      'Renovación · Vencida 2d',
    );
    expect(originalReasonLabel(makeTask({ category: 'cobranza', shortTag: 'Vencido 4d' }))).toBe(
      'Cobranza · Vencido 4d',
    );

    const r1 = makeTask({
      itemKey: 'rechazo:POL-1:0000123456',
      externalFolio: '0000123456',
      amountSummary: '$2,180.00',
    });
    const r2 = makeTask({
      itemKey: 'rechazo:POL-1:0000123457',
      externalFolio: '0000123457',
      amountSummary: '$1,950.00',
    });
    const single = makeTask({
      itemKey: 'rechazo:POL-2:999',
      policyId: 'p2',
      policyNumber: 'POL-2',
      externalFolio: '999',
    });
    const dupes = duplicateReceiptKeys([
      { item: r1, origin: 'urgent', status: 'pendiente' },
      { item: r2, origin: 'urgent', status: 'contactado' },
      { item: single, origin: 'urgent', status: 'pendiente' },
    ]);
    expect(dupes.has(r1.itemKey)).toBe(true);
    expect(dupes.has(r2.itemKey)).toBe(true);
    expect(dupes.has(single.itemKey)).toBe(false);
    expect(pendingItemDetail(r1)).toBe('Recibo …123456 · $2,180.00');
  });
});

describe('Momento 2 WhatsApp message and URL builder', () => {
  it('builds encoded wa.me URL with category-tailored Spanish message', () => {
    const url = buildWhatsAppUrl(makeTask({ category: 'rechazo' }));
    expect(url).toMatch(/^https:\/\/wa\.me\/525512345678\?text=/);
    const decoded = decodeURIComponent((url ?? '').split('text=')[1] ?? '');
    expect(decoded).toContain('Hola Sofía');
    expect(decoded).toContain('no pasó el cobro');
    expect(decoded).toContain('GNP · Autos · POL-1');
  });

  it('prefills a custom template with client and policy data, preserving line breaks', () => {
    const url = buildWhatsAppUrl(makeTask(), 'Hola {{nombre}} 👋\nPóliza {{poliza}} & seguimiento');
    expect(new URL(url ?? '').searchParams.get('text')).toBe(
      'Hola Sofía 👋\nPóliza GNP · Autos · POL-1 & seguimiento',
    );
  });

  it('uses the assigned template before the general one and ignores unassigned drafts', () => {
    const templates = [
      { id: 'general', name: 'General', message: 'Hola {{cliente}}', reason: 'general' },
      { id: 'payment', name: 'Cobranza', message: 'Póliza {{numero_poliza}}', reason: 'cobranza' },
      { id: 'draft', name: 'Borrador', message: 'Borrador', reason: null },
    ] as const;
    const payment = new URL(buildWhatsAppUrl(makeTask(), selectWhatsAppTemplate(templates, 'cobranza')) ?? '');
    const general = new URL(buildWhatsAppUrl(makeTask(), selectWhatsAppTemplate(templates, 'renovacion')) ?? '');
    expect(payment.searchParams.get('text')).toBe('Póliza POL-1');
    expect(general.searchParams.get('text')).toBe('Hola Sofía Mendoza Ruiz');
    expect(selectWhatsAppTemplate(templates.slice(2), 'renovacion')).toBeUndefined();
  });

  it('uses category copy after clearing the template', () => {
    const task = makeTask({ category: 'cobranza' });
    expect(buildWhatsAppUrl(task, '  ')).toBe(buildWhatsAppUrl(task, null));
  });

  it('produces tailored copy for each attention category', () => {
    expect(buildWhatsAppMessage(makeTask({ category: 'renovacion' }))).toContain('renovar');
    expect(buildWhatsAppMessage(makeTask({ category: 'cobranza' }))).toContain('pago pendiente');
    expect(buildWhatsAppMessage(makeTask({ category: 'cancelacion' }))).toContain('cancelación');
    expect(buildWhatsAppMessage(makeTask({ category: 'bot' }))).toContain('mensaje');
  });

  it('returns null URL when waDigits is missing', () => {
    expect(buildWhatsAppUrl(makeTask({ phone: null, waDigits: null }))).toBeNull();
    expect(buildWhatsAppUrl(makeTask({ waDigits: '' }))).toBeNull();
  });

  it('extracts first name safely and synthesizes ClientRow summary only for saved contacts', () => {
    expect(firstNameOf('  Diego Herrera Campos  ')).toBe('Diego');
    expect(firstNameOf('   ')).toBe('Hola');
    expect(summaryRowFromTask(makeTask({ contactId: null }))).toBeNull();
    const summary = summaryRowFromTask(makeTask());
    expect(summary?.id).toBe('0193b2c4-0000-7000-8000-000000000001');
    expect(summary?.name).toBe('Sofía Mendoza Ruiz');
    expect(summary?.wa_id).toBeNull();
    expect(summary?.phone).toBe('+525512345678');
  });
});

describe('Momento 2 celebration daily trigger guard', () => {
  it('fires ONLY on 1 -> 0 transition and never on mount, intermediate, or undo', () => {
    const storage = makeMemoryStorage();
    expect(
      shouldTriggerCelebration({
        prevUrgentPending: 3,
        nextUrgentPending: 2,
        today: '2026-12-08',
        reducedMotion: false,
        storage,
      }),
    ).toBe(false);
    expect(
      shouldTriggerCelebration({
        prevUrgentPending: 0,
        nextUrgentPending: 0,
        today: '2026-12-08',
        reducedMotion: false,
        storage,
      }),
    ).toBe(false);
    expect(
      shouldTriggerCelebration({
        prevUrgentPending: 0,
        nextUrgentPending: 1,
        today: '2026-12-08',
        reducedMotion: false,
        storage,
      }),
    ).toBe(false);
    expect(
      shouldTriggerCelebration({
        prevUrgentPending: 1,
        nextUrgentPending: 0,
        today: '2026-12-08',
        reducedMotion: false,
        storage,
      }),
    ).toBe(true);
  });

  it('skips when reducedMotion is true', () => {
    const storage = makeMemoryStorage();
    expect(
      shouldTriggerCelebration({
        prevUrgentPending: 1,
        nextUrgentPending: 0,
        today: '2026-12-08',
        reducedMotion: true,
        storage,
      }),
    ).toBe(false);
  });

  it('enforces max once per day via storage and allows again the next day', () => {
    const storage = makeMemoryStorage();
    markCelebrationFired('2026-12-08', storage);
    expect(
      shouldTriggerCelebration({
        prevUrgentPending: 1,
        nextUrgentPending: 0,
        today: '2026-12-08',
        reducedMotion: false,
        storage,
      }),
    ).toBe(false);
    expect(
      shouldTriggerCelebration({
        prevUrgentPending: 1,
        nextUrgentPending: 0,
        today: '2026-12-09',
        reducedMotion: false,
        storage,
      }),
    ).toBe(true);
  });
});
