// Bot candidates, follow-up routing into the four milestones, and the ordering inside each one.
import { normalizePhoneE164, toWhatsAppUrlDigits } from '@/lib/carrier-import/core/phone';
import { REASON_LABEL } from './attention-reasons';
import type {
  AttentionCategory,
  AttentionTaskItem,
  CandidateTask,
  QueueBotCaseRow,
  QueueFollowupRow,
} from './attention-queue-types';
import { calendarDaysBetween, mexicoToday, URGENT_RENEWAL_DAYS } from './carrier-status';

export function buildBotCandidate(row: QueueBotCaseRow): CandidateTask {
  const normalized = row.phone !== null ? normalizePhoneE164(row.phone) : null;
  const phone = normalized?.ok === true ? normalized.value : row.phone;
  const digits = normalized?.ok === true ? toWhatsAppUrlDigits(normalized.value) : '';
  return {
    latestObservedAt: row.since,
    endOn: null,
    item: {
      itemKey: `bot:${row.conversationId}`,
      milestone: 'urgent',
      baseMilestone: 'urgent',
      followupStatus: 'pendiente',
      category: 'bot',
      contactId: row.contactId,
      policyId: null,
      clientName: row.clientName,
      phone,
      waDigits: digits !== '' ? digits : null,
      shortTag: REASON_LABEL[row.reason],
      tone: row.reason === 'te_busca' ? 'red' : 'amber',
      policySummary: 'WhatsApp',
      amountSummary: null,
      suggestedSnoozeDays: 2,
      contactedAt: null,
      resolvedAt: null,
      snoozeUntil: null,
      daysUntil: null,
      conversationId: row.conversationId,
    },
  };
}

function hasEscalatedSinceContact(candidate: CandidateTask, followup: QueueFollowupRow): boolean {
  const { item, latestObservedAt, endOn } = candidate;
  const anchorAt = followup.resolved_at ?? followup.contacted_at;
  if (item.category === 'rechazo' && latestObservedAt !== null && latestObservedAt > anchorAt) {
    return true;
  }
  if (
    item.category === 'renovacion' &&
    item.daysUntil !== null &&
    item.daysUntil <= URGENT_RENEWAL_DAYS &&
    endOn !== null
  ) {
    const contactedDay = mexicoToday(new Date(anchorAt));
    return calendarDaysBetween(contactedDay, endOn) > URGENT_RENEWAL_DAYS;
  }
  return false;
}

const URGENT_CATEGORY_ORDER: Readonly<Record<AttentionCategory, number>> = {
  rechazo: 1,
  cancelacion: 2,
  renovacion: 3,
  cobranza: 4,
  bot: 5,
};

function compareUrgent(a: AttentionTaskItem, b: AttentionTaskItem): number {
  const catDiff = URGENT_CATEGORY_ORDER[a.category] - URGENT_CATEGORY_ORDER[b.category];
  if (catDiff !== 0) return catDiff;
  const daysA = a.daysUntil ?? Number.POSITIVE_INFINITY;
  const daysB = b.daysUntil ?? Number.POSITIVE_INFINITY;
  if (daysA !== daysB) return daysA - daysB;
  return a.clientName.localeCompare(b.clientName, 'es-MX');
}

function compareNext(a: AttentionTaskItem, b: AttentionTaskItem): number {
  const daysA = a.daysUntil ?? Number.POSITIVE_INFINITY;
  const daysB = b.daysUntil ?? Number.POSITIVE_INFINITY;
  if (daysA !== daysB) return daysA - daysB;
  if (a.category !== b.category) return a.category === 'renovacion' ? -1 : 1;
  return a.clientName.localeCompare(b.clientName, 'es-MX');
}

function compareContacted(a: AttentionTaskItem, b: AttentionTaskItem): number {
  return (b.contactedAt ?? '').localeCompare(a.contactedAt ?? '');
}

function compareDone(a: AttentionTaskItem, b: AttentionTaskItem): number {
  const stampA = a.resolvedAt ?? a.contactedAt ?? '';
  const stampB = b.resolvedAt ?? b.contactedAt ?? '';
  return stampB.localeCompare(stampA);
}

export function routeCandidatesToMilestones(
  candidates: readonly CandidateTask[],
  followups: readonly QueueFollowupRow[],
  today: string,
): {
  readonly urgent: AttentionTaskItem[];
  readonly next: AttentionTaskItem[];
  readonly contacted: AttentionTaskItem[];
  readonly done: AttentionTaskItem[];
} {
  const followupByKey = new Map(followups.map((f) => [f.item_key, f]));
  const urgent: AttentionTaskItem[] = [];
  const next: AttentionTaskItem[] = [];
  const contacted: AttentionTaskItem[] = [];
  const done: AttentionTaskItem[] = [];

  for (const candidate of candidates) {
    const followup = followupByKey.get(candidate.item.itemKey);
    if (followup?.undone_at === null) {
      const status = followup.status ?? 'atendido';
      if (status === 'contactado') {
        contacted.push({
          ...candidate.item,
          milestone: 'contacted',
          followupStatus: 'contactado',
          tone: 'blue',
          contactedAt: followup.contacted_at,
          resolvedAt: null,
          snoozeUntil: null,
        });
        continue;
      }
      const isWithinSnooze = followup.snooze_until === null || followup.snooze_until >= today;
      if (isWithinSnooze && !hasEscalatedSinceContact(candidate, followup)) {
        done.push({
          ...candidate.item,
          milestone: 'done',
          followupStatus: 'atendido',
          tone: 'green',
          contactedAt: followup.contacted_at,
          resolvedAt: followup.resolved_at ?? null,
          snoozeUntil: followup.snooze_until,
        });
        continue;
      }
    }
    if (candidate.item.baseMilestone === 'urgent') {
      urgent.push(candidate.item);
    } else {
      next.push(candidate.item);
    }
  }
  urgent.sort(compareUrgent);
  next.sort(compareNext);
  contacted.sort(compareContacted);
  done.sort(compareDone);
  return { urgent, next, contacted, done };
}
