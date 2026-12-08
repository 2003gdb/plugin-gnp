import { describe, expect, it } from 'vitest';
import type { AttentionQueue, AttentionTaskItem } from '@/lib/crm/attention-queue';
import {
  buildWhatsAppMessage,
  buildWhatsAppUrl,
  computeUrgentProgress,
  firstNameOf,
  groupQueueEntries,
  markCelebrationFired,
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
    category: 'rechazo',
    contactId: '0193b2c4-0000-7000-8000-000000000001',
    policyId: '0193b2c4-0000-7000-8000-000000000002',
    clientName: 'Sofía Mendoza Ruiz',
    phone: '+525512345678',
    waDigits: '525512345678',
    shortTag: 'Rechazo',
    tone: 'red',
    policySummary: 'GNP · Autos · POL-1',
    amountSummary: '$2,180.00',
    suggestedSnoozeDays: 2,
    contactedAt: null,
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

  it('groups entries into urgent, next, and done and respects sub-filters', () => {
    const queue: AttentionQueue = {
      urgent: [
        makeTask({ itemKey: 'r1', category: 'rechazo' }),
        makeTask({ itemKey: 'c1', category: 'cancelacion', shortTag: 'Cancelado' }),
      ],
      next: [
        makeTask({
          itemKey: 'n1',
          milestone: 'next',
          category: 'renovacion',
          tone: 'amber',
          shortTag: 'Renueva en 16d',
        }),
      ],
      done: [
        makeTask({
          itemKey: 'd1',
          milestone: 'done',
          category: 'cobranza',
          tone: 'green',
          contactedAt: '2026-12-08T10:00:00Z',
        }),
      ],
      freshness: {
        lastUploadAt: '2026-12-08T09:00:00Z',
        uploadsByKind: {},
        daysSinceLastUpload: 0,
        isStale: false,
        hasAnyUpload: true,
      },
      counts: { urgent: 2, next: 1, done: 1 },
      hasBotEngine: false,
    };

    const entries = toQueueEntries(queue);
    const allGrouped = groupQueueEntries(entries, 'all');
    expect(allGrouped.urgent).toHaveLength(2);
    expect(allGrouped.next).toHaveLength(1);
    expect(allGrouped.done).toHaveLength(1);

    const rechazoOnly = groupQueueEntries(entries, 'rechazo');
    expect(rechazoOnly.urgent.map((e) => e.item.itemKey)).toEqual(['r1']);
    expect(rechazoOnly.next).toHaveLength(0);
    expect(rechazoOnly.done).toHaveLength(0);
  });

  it('computes Hito 1 progress strictly over urgent-origin items', () => {
    const entries = [
      { item: makeTask({ itemKey: 'u1' }), origin: 'urgent' as const, done: true },
      { item: makeTask({ itemKey: 'u2' }), origin: 'urgent' as const, done: false },
      { item: makeTask({ itemKey: 'u3' }), origin: 'urgent' as const, done: false },
      { item: makeTask({ itemKey: 'n1', milestone: 'next' }), origin: 'next' as const, done: true },
    ];
    expect(computeUrgentProgress(entries)).toEqual({
      completed: 1,
      total: 3,
      percent: 33,
      urgentPending: 2,
      isComplete: false,
    });

    const allDone = entries.map((e) => (e.origin === 'urgent' ? { ...e, done: true } : e));
    expect(computeUrgentProgress(allDone)).toEqual({
      completed: 3,
      total: 3,
      percent: 100,
      urgentPending: 0,
      isComplete: true,
    });
  });
});

describe('Momento 2 WhatsApp message and URL builder', () => {
  it('builds encoded wa.me URL with category-tailored Spanish message', () => {
    const url = buildWhatsAppUrl(makeTask({ category: 'rechazo' }));
    expect(url).toMatch(/^https:\/\/wa\.me\/525512345678\?text=/);
    const decoded = decodeURIComponent((url ?? '').split('text=')[1] ?? '');
    expect(decoded).toContain('Hola Sofía');
    expect(decoded).toContain('rechazo');
    expect(decoded).toContain('GNP · Autos · POL-1');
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
