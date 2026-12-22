import { describe, expect, it, vi } from 'vitest';
import type { QueueEntry } from '@/components/crm/attention-v2/helpers';
import {
  attentionCalendarEvents,
  birthdayInMonth,
  calendarGrid,
  nextCalendarMonth,
  readCalendarMonth,
} from './agent-calendar';
import type { AttentionTaskItem } from './attention-queue-types';
import { loadAgentCalendar } from './agent-calendar-data';
import { listPaths } from './list-query';

vi.mock('server-only', () => ({}));
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({}) }));
const allCalendarRows = vi.hoisted(() =>
  vi.fn<() => Promise<unknown[]>>(() => Promise.resolve([])),
);
vi.mock('./attention-observations-data', () => ({ allRows: allCalendarRows }));
vi.mock('./attention-queue-data', () => ({
  loadAttentionInputs: () => Promise.resolve({}),
  loadAttentionQueue: () => Promise.resolve({ urgent: [], next: [task], contacted: [], done: [] }),
  toBotCaseRows: () => [],
}));

const today = '2026-12-19';
const task: AttentionTaskItem = {
  itemKey: 'renovacion:123',
  milestone: 'next',
  baseMilestone: 'next',
  followupStatus: 'pendiente',
  category: 'renovacion',
  contactId: 'client-id',
  policyId: 'policy-id',
  clientName: 'Cliente de prueba',
  phone: null,
  waDigits: null,
  shortTag: 'Renovación',
  tone: 'amber',
  policySummary: 'GNP · Autos',
  amountSummary: null,
  suggestedSnoozeDays: 2,
  contactedAt: null,
  snoozeUntil: null,
  daysUntil: 15,
};

const entry = (item: AttentionTaskItem): QueueEntry => ({
  item,
  origin: item.baseMilestone,
  status: item.followupStatus,
});

describe('agent calendar', () => {
  it('shows the verification reminder only in the closing month and preserves a recorded date', async () => {
    const vehicle = {
      id: 'vehicle-1',
      brand: 'Auto',
      sub_brand: 'Prueba',
      model_year: 2020,
      plates: 'ABC-120',
      circulation_state: 'CDMX',
      contacts: { name: 'Cliente' },
      contact_id: 'client-id',
      verification_due_on: null,
    };
    const load = (rawMonth: string) => {
      allCalendarRows
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([
          vehicle,
          { ...vehicle, id: 'vehicle-2', verification_due_on: '2026-12-22' },
        ]);
      return loadAgentCalendar({
        agentId: 'agent-id',
        rawMonth,
        today,
        readAttention: () =>
          Promise.resolve({ counts: { te_busca: 0, cotizar: 0, pausa: 0 }, rows: [], info: {} }),
      });
    };
    const november = await load('2026-11');
    expect(november.estimatedVerifications).toHaveLength(1);
    expect(november.events).toEqual([]);
    const december = await load('2026-12');
    expect(december.events).toMatchObject([
      {
        kind: 'verification',
        date: '2026-12-16',
        detail: 'Avisar de verificación · noviembre–diciembre · Auto Prueba 2020 ABC-120',
        action: { contactId: 'client-id', tab: 'datos' },
      },
      { kind: 'verification', date: '2026-12-22' },
    ]);
  });

  it('opens WhatsApp with the birthday and verification messages', async () => {
    allCalendarRows
      .mockResolvedValueOnce([
        { id: 'p1', name: 'Ana López', birth_date: '1990-12-05', phone: '5512345678', wa_id: null },
        { id: 'p2', name: 'Sin Número', birth_date: '1990-12-06', phone: null, wa_id: null },
      ])
      .mockResolvedValueOnce([
        {
          id: 'vehicle-1',
          brand: 'Nissan',
          sub_brand: 'Versa',
          description: null,
          model_year: 2021,
          plates: 'ABC-120',
          circulation_state: 'CDMX',
          contacts: { name: 'Ana López', phone: '5512345678', wa_id: null },
          contact_id: 'p1',
          verification_due_on: '2026-12-22',
        },
      ]);
    const { events } = await loadAgentCalendar({
      agentId: 'agent-id',
      rawMonth: '2026-12',
      today,
      readAttention: () =>
        Promise.resolve({ counts: { te_busca: 0, cotizar: 0, pausa: 0 }, rows: [], info: {} }),
    });
    const text = (id: string): string | null => {
      const url = events.find((event) => event.id === id)?.whatsappUrl ?? null;
      return url === null ? null : new URL(url).searchParams.get('text');
    };
    expect(text('birthday:p1')).toMatch(/^¡Feliz cumpleaños, Ana!/);
    expect(text('birthday:p2')).toBeNull();
    expect(text('verification:vehicle-1')).toContain('tu Nissan Versa 2021.');
  });

  it.each([
    ['mfa', []],
    ['unavailable', ['attention']],
  ] as const)(
    'keeps commercial tasks when the conversations reader returns %s',
    async (issue, failed) => {
      const calendar = await loadAgentCalendar({
        agentId: 'agent-id',
        rawMonth: undefined,
        today,
        readAttention: () =>
          Promise.resolve({
            counts: { te_busca: 0, cotizar: 0, pausa: 0 },
            rows: [],
            info: {},
            issue,
          }),
      });
      expect(calendar.queueEntries).toMatchObject([entry(task)]);
      expect(calendar.failed).toEqual(failed);
    },
  );

  it('uses the current month for invalid requests and navigates across years', () => {
    expect(readCalendarMonth('2026-13', today)).toBe('2026-12');
    expect(readCalendarMonth(['2026-04'], today)).toBe('2026-12');
    expect(nextCalendarMonth('2026-12')).toBe('2027-01');
    expect(calendarGrid('2027-02')).toHaveLength(28);
    expect(calendarGrid('2026-12').slice(0, 3)).toEqual([null, '2026-12-01', '2026-12-02']);
  });

  it('repeats birthdays annually and keeps leap-day birthdays visible in February', () => {
    expect(birthdayInMonth('2000-02-29', '2028-02')).toBe('2028-02-29');
    expect(birthdayInMonth('2000-02-29', '2027-02')).toBe('2027-02-28');
    expect(birthdayInMonth('2000-02-29', '2027-03')).toBeNull();
    expect(birthdayInMonth('2000-02-29', '1999-02')).toBeNull();
    expect(birthdayInMonth(null, '2027-02')).toBeNull();
  });

  it('uses the queue groups and keeps actionable dates and links', () => {
    const bot = entry({
      ...task,
      itemKey: 'bot:case',
      category: 'bot',
      baseMilestone: 'urgent',
      daysUntil: null,
      conversationId: 'case',
      contactId: null,
    });
    const overdue = entry({
      ...task,
      itemKey: 'cobranza:456:1',
      daysUntil: -2,
      followupStatus: 'contactado',
    });
    const done = entry({
      ...task,
      itemKey: 'renovacion:789',
      followupStatus: 'atendido',
      resolvedAt: '2026-12-19T02:00:00Z',
    });
    const cancelled = entry({
      ...task,
      itemKey: 'cobranza:999:1',
      category: 'cobranza',
      baseMilestone: 'urgent',
      graceState: 'grace_expired',
      daysUntil: -5,
    });
    const events = attentionCalendarEvents(
      [done, cancelled, overdue, entry(task), bot],
      today,
      { paths: listPaths('agent'), templates: [] },
    );
    expect(events).toMatchObject([
      { group: 'urgent', date: today, action: { href: '/admin/ver/agent/casos/case' } },
      {
        group: 'next',
        date: '2027-01-03',
        action: { contactId: 'client-id', tab: 'cotizacion', policyTarget: { id: 'policy-id' } },
      },
      { group: 'cancelled', date: today },
      { group: 'contacted', date: today },
      { group: 'done', date: '2026-12-18' },
    ]);
    expect(events[2]).not.toHaveProperty('detail');
  });
});
