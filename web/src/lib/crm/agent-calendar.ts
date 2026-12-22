import {
  ATTENTION_GROUPS,
  type AttentionGroupKey,
} from '@/components/crm/attention-v2/attention-groups';
import {
  buildWhatsAppUrl,
  groupQueueEntries,
  type QueueEntry,
} from '@/components/crm/attention-v2/helpers';
import type { WhatsAppTemplate } from '@/lib/whatsapp/message-template';
import type { AttentionTaskItem } from './attention-queue-types';
import { addCalendarDays, mexicoToday } from './carrier-calendar';
import { ATTENTION_QUERY, listHref, type ListPaths, type Tab } from './list-query';

export type CalendarKind = 'attention' | 'birthday' | 'verification';

export type CalendarAction =
  | {
      contactId: string;
      tab: Tab;
      policyTarget?: { id: string | null; number: string | null; cancellation: boolean };
    }
  | { href: string };

interface CalendarEventBase {
  readonly id: string;
  readonly date: string;
  readonly title: string;
  readonly action: CalendarAction | null;
  /** Opens the client's WhatsApp with the case's message; null without a number. */
  readonly whatsappUrl: string | null;
}

export interface CalendarAttentionEvent extends CalendarEventBase {
  readonly kind: 'attention';
  readonly group: AttentionGroupKey;
  readonly entry: QueueEntry;
}

interface CalendarOccasion extends CalendarEventBase {
  readonly kind: 'birthday' | 'verification';
  readonly detail: string;
}

export type CalendarEvent = CalendarAttentionEvent | CalendarOccasion;

export const calendarDate = (day: string): Date => new Date(`${day}T00:00:00Z`);
export const calendarMonth = (day: string): string => day.slice(0, 7);

export function readCalendarMonth(raw: string | string[] | undefined, today: string): string {
  return typeof raw === 'string' && /^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(raw)
    ? raw
    : calendarMonth(today);
}

export function nextCalendarMonth(month: string): string {
  const day = calendarDate(`${month}-01`);
  day.setUTCMonth(day.getUTCMonth() + 1);
  return calendarMonth(day.toISOString());
}

export function calendarGrid(month: string): (string | null)[] {
  const first = `${month}-01`;
  const days: (string | null)[] = Array.from(
    { length: (calendarDate(first).getUTCDay() + 6) % 7 },
    () => null,
  );
  for (let day = first; calendarMonth(day) === month; day = addCalendarDays(day, 1)) days.push(day);
  while (days.length % 7 !== 0) days.push(null);
  return days;
}

/** In years without February 29, display that birthday on February 28. */
export function birthdayInMonth(birthDate: string | null, month: string): string | null {
  if (birthDate === null) return null;
  if (birthDate.slice(5, 7) !== month.slice(5, 7)) return null;
  const day = month + birthDate.slice(7);
  if (day < birthDate) return null;
  return birthDate.endsWith('-02-29') && calendarDate(day).getUTCMonth() === 2
    ? `${month}-28`
    : day;
}

export function attentionCalendarEvents(
  entries: readonly QueueEntry[],
  today: string,
  links: { paths: ListPaths; templates: readonly WhatsAppTemplate[] },
): CalendarAttentionEvent[] {
  const grouped = groupQueueEntries(entries, 'all');
  return ATTENTION_GROUPS.flatMap(({ key }) =>
    grouped[key].map((entry) => {
      const { item } = entry;
      return {
        id: `${item.itemKey}:${item.insurer ?? ''}`,
        kind: 'attention',
        group: key,
        entry,
        date: attentionDate(entry, today),
        title: item.clientName,
        action: attentionAction(item, links.paths),
        whatsappUrl: buildWhatsAppUrl(item, links.templates),
      };
    }),
  );
}

function attentionDate({ status, item }: QueueEntry, today: string): string {
  if (status === 'atendido') {
    const completedAt = item.resolvedAt ?? item.contactedAt;
    return completedAt === null ? today : mexicoToday(new Date(completedAt));
  }
  return item.daysUntil === null || item.daysUntil < 0
    ? today
    : addCalendarDays(today, item.daysUntil);
}

function attentionAction(item: AttentionTaskItem, paths: ListPaths): CalendarAction {
  if (item.contactId !== null) {
    if (item.category === 'bot') return { contactId: item.contactId, tab: 'whatsapp' };
    const number = item.policyNumber ?? null;
    return {
      contactId: item.contactId,
      tab: 'cotizacion',
      ...(item.policyId === null && number === null
        ? {}
        : {
            policyTarget: {
              id: item.policyId,
              number,
              cancellation: item.category === 'cancelacion',
            },
          }),
    };
  }
  return {
    href:
      item.conversationId === undefined
        ? listHref(ATTENTION_QUERY, { path: paths.path })
        : `${paths.cases}/${encodeURIComponent(item.conversationId)}`,
  };
}
