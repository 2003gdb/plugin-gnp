// Pure helpers for the Momento 2 ultra-minimalist attention queue: filtering, progress,
// WhatsApp link building, celebration daily guard, and ClientDrawer summary synthesis.
import type {
  AttentionCategory,
  AttentionQueue,
  AttentionTaskItem,
} from '@/lib/crm/attention-queue';
import type { ClientRow } from '@/lib/crm/clients-data';

export type AttentionSubFilter =
  'all' | 'rechazo' | 'renovacion' | 'cobranza' | 'cancelacion' | 'bot';

export interface SubFilterOption {
  readonly id: AttentionSubFilter;
  readonly label: string;
}

export interface QueueEntry {
  readonly item: AttentionTaskItem;
  /** Original milestone at load time so Hito 1 progress tracks urgent completions accurately. */
  readonly origin: 'urgent' | 'next' | 'done';
  readonly done: boolean;
}

export interface UrgentProgress {
  readonly completed: number;
  readonly total: number;
  readonly percent: number;
  readonly urgentPending: number;
  readonly isComplete: boolean;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const BASE_FILTERS: readonly SubFilterOption[] = [
  { id: 'rechazo', label: 'Rechazos' },
  { id: 'renovacion', label: 'Renovaciones' },
  { id: 'cobranza', label: 'Cobranza' },
  { id: 'cancelacion', label: 'Cancelaciones' },
];

const BOT_FILTER: SubFilterOption = { id: 'bot', label: 'Chats' };

/** Returns the sub-filter pills; includes `Chats` only when the agent has a connected bot engine. */
export function subFilterTabs(hasBotEngine: boolean): readonly SubFilterOption[] {
  return hasBotEngine ? [...BASE_FILTERS, BOT_FILTER] : BASE_FILTERS;
}

/** Flattens a server `AttentionQueue` into reactive entries preserving each item's origin milestone. */
export function toQueueEntries(queue: AttentionQueue): QueueEntry[] {
  return [
    ...queue.urgent.map((item): QueueEntry => ({ item, origin: 'urgent', done: false })),
    ...queue.next.map((item): QueueEntry => ({ item, origin: 'next', done: false })),
    ...queue.done.map((item): QueueEntry => ({ item, origin: 'done', done: true })),
  ];
}

/** Filters entries by active sub-filter pill (`all` includes every category, including `cancelacion`). */
export function matchesSubFilter(category: AttentionCategory, filter: AttentionSubFilter): boolean {
  if (filter === 'all') return true;
  return category === filter;
}

/** Splits entries into the three collapsible milestone groups after applying the active sub-filter. */
export function groupQueueEntries(
  entries: readonly QueueEntry[],
  filter: AttentionSubFilter,
): {
  readonly urgent: readonly QueueEntry[];
  readonly next: readonly QueueEntry[];
  readonly done: readonly QueueEntry[];
} {
  const urgent: QueueEntry[] = [];
  const next: QueueEntry[] = [];
  const done: QueueEntry[] = [];
  for (const entry of entries) {
    if (!matchesSubFilter(entry.item.category, filter)) continue;
    if (entry.done) done.push(entry);
    else if (entry.origin === 'urgent') urgent.push(entry);
    else next.push(entry);
  }
  return { urgent, next, done };
}

/** Computes Hito 1 progress bar stats from the current queue entries. */
export function computeUrgentProgress(entries: readonly QueueEntry[]): UrgentProgress {
  let total = 0;
  let completed = 0;
  let urgentPending = 0;
  for (const entry of entries) {
    if (entry.origin !== 'urgent') continue;
    total += 1;
    if (entry.done) completed += 1;
    else urgentPending += 1;
  }
  const percent = total === 0 ? 100 : Math.round((completed / total) * 100);
  return {
    completed,
    total,
    percent,
    urgentPending,
    isComplete: total > 0 && urgentPending === 0,
  };
}

/** Extracts the client's first name for calm Spanish greetings and toast copy. */
export function firstNameOf(fullName: string): string {
  const trimmed = fullName.trim();
  if (trimmed === '') return 'Hola';
  return trimmed.split(/\s+/)[0] ?? trimmed;
}

/** Builds a concise, carrier-truthful Spanish WhatsApp message tailored to the task category. */
export function buildWhatsAppMessage(item: AttentionTaskItem): string {
  const first = firstNameOf(item.clientName);
  const greeting = item.clientName.trim() === '' ? 'Hola' : `Hola ${first}`;
  const policyPart = item.policySummary !== '' ? ` (${item.policySummary})` : '';
  switch (item.category) {
    case 'rechazo':
      return `${greeting}, te escribo porque hubo un rechazo en el cobro de tu póliza${policyPart}. ¿Lo revisamos juntos?`;
    case 'renovacion':
      return `${greeting}, tu póliza${policyPart} está próxima a renovar. ¿Revisamos juntos las opciones?`;
    case 'cobranza':
      return `${greeting}, te escribo para recordarte el pago pendiente de tu póliza${policyPart}. ¿Te apoyo con los datos?`;
    case 'cancelacion':
      return `${greeting}, vi un aviso de cancelación en tu póliza${policyPart}. ¿Lo revisamos hoy?`;
    case 'bot':
      return `${greeting}, vi tu mensaje. ¿En qué te puedo ayudar?`;
  }
}

/** Builds an external `https://wa.me/...` link for an item with valid WhatsApp digits, or null. */
export function buildWhatsAppUrl(item: AttentionTaskItem): string | null {
  if (item.waDigits === null || item.waDigits === '') return null;
  const text = buildWhatsAppMessage(item);
  return `https://wa.me/${item.waDigits}?text=${encodeURIComponent(text)}`;
}

const CELEBRATION_STORAGE_PREFIX = 'momento2:confetti:';

/**
 * Pure guard for the calm brand-palette confetti burst:
 * - Fires ONLY on the exact `1 → 0` urgent transition (never on mount or intermediate completions).
 * - Skipped when `reducedMotion` is true.
 * - Fires at most once per calendar day (`today`) via sessionStorage.
 */
export function shouldTriggerCelebration(input: {
  readonly prevUrgentPending: number;
  readonly nextUrgentPending: number;
  readonly today: string;
  readonly reducedMotion: boolean;
  readonly storage: StorageLike | null;
}): boolean {
  if (input.prevUrgentPending !== 1 || input.nextUrgentPending !== 0) return false;
  if (input.reducedMotion) return false;
  if (input.storage === null) return true;
  try {
    return input.storage.getItem(`${CELEBRATION_STORAGE_PREFIX}${input.today}`) !== '1';
  } catch {
    return true;
  }
}

/** Records that today's celebration burst has already fired in sessionStorage. */
export function markCelebrationFired(today: string, storage: StorageLike | null): void {
  if (storage === null) return;
  try {
    storage.setItem(`${CELEBRATION_STORAGE_PREFIX}${today}`, '1');
  } catch {
    // Ignore storage quota or private browsing restrictions.
  }
}

/** Synthesizes a minimal ClientRow so ClientDrawer opens instantly from Momento 2 rows. */
export function summaryRowFromTask(item: AttentionTaskItem): ClientRow | null {
  if (item.contactId === null) return null;
  return {
    id: item.contactId,
    name: item.clientName,
    wa_id: null,
    phone: item.phone,
    client_type: 'cliente',
    insurers: [],
    quoteStatus: null,
    policy: null,
  };
}
