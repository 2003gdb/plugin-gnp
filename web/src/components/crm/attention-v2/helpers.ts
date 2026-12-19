// Pure helpers for the Momento 2 ultra-minimalist attention queue: filtering, progress,
// status synchronization, WhatsApp link building, celebration guard, and ClientDrawer summary.
import type {
  AttentionCategory,
  AttentionQueue,
  AttentionTaskItem,
  FollowupStatus,
} from '@/lib/crm/attention-queue';
import {
  formatReceiptGraceInfo,
  isGraceExpiredReasonLabel,
  isGraceReasonLabel,
  REJECTED_PAYMENT_TAG,
} from '@/lib/crm/receipt-grace';
import type { ClientRow } from '@/lib/crm/client-types';
import { renderWhatsAppTemplate } from '@/lib/whatsapp/message-template';

export type AttentionSubFilter =
  'all' | 'rechazo' | 'renovacion' | 'cobranza' | 'cancelacion' | 'bot';

export interface SubFilterOption {
  readonly id: AttentionSubFilter;
  readonly label: string;
}

export interface QueueEntry {
  readonly item: AttentionTaskItem;
  /** Original pending milestone (`urgent` | `next`) so undoing restores the item's true section. */
  readonly origin: 'urgent' | 'next';
  /** Live follow-up state synchronized between Por atender and the client drawer. */
  readonly status: FollowupStatus;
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
    ...queue.urgent.map((item): QueueEntry => ({
      item,
      origin: item.baseMilestone,
      status: 'pendiente',
    })),
    ...queue.next.map((item): QueueEntry => ({
      item,
      origin: item.baseMilestone,
      status: 'pendiente',
    })),
    ...queue.contacted.map((item): QueueEntry => ({
      item,
      origin: item.baseMilestone,
      status: 'contactado',
    })),
    ...queue.done.map((item): QueueEntry => ({
      item,
      origin: item.baseMilestone,
      status: 'atendido',
    })),
  ];
}

export interface FollowupStatusPatch {
  readonly itemKey: string;
  readonly status: FollowupStatus;
  readonly contactedAt?: string | null | undefined;
  readonly resolvedAt?: string | null | undefined;
  readonly snoozeUntil?: string | null | undefined;
}

/** Updates one queue item's follow-up status while preserving its original reason and milestone. */
export function applyFollowupStatus(
  entries: readonly QueueEntry[],
  patch: FollowupStatusPatch,
): QueueEntry[] {
  return entries.map((entry) => {
    if (entry.item.itemKey !== patch.itemKey) return entry;
    const milestone =
      patch.status === 'contactado'
        ? 'contacted'
        : patch.status === 'atendido'
          ? 'done'
          : entry.origin;
    const tone =
      patch.status === 'contactado'
        ? 'blue'
        : patch.status === 'atendido'
          ? 'green'
          : entry.origin === 'urgent'
            ? 'red'
            : 'amber';
    return {
      ...entry,
      status: patch.status,
      item: {
        ...entry.item,
        milestone,
        followupStatus: patch.status,
        tone,
        contactedAt: patch.contactedAt !== undefined ? patch.contactedAt : entry.item.contactedAt,
        resolvedAt: patch.resolvedAt !== undefined ? patch.resolvedAt : entry.item.resolvedAt,
        snoozeUntil: patch.snoozeUntil !== undefined ? patch.snoozeUntil : entry.item.snoozeUntil,
      },
    };
  });
}

/** Filters entries by active sub-filter pill (`all` includes every category, including `cancelacion`). */
export function matchesSubFilter(category: AttentionCategory, filter: AttentionSubFilter): boolean {
  if (filter === 'all') return true;
  return category === filter;
}

/** Splits entries into collapsible sections: cancelled/lapsed, urgent, next, contacted, and done. */
export function groupQueueEntries(
  entries: readonly QueueEntry[],
  filter: AttentionSubFilter,
): {
  readonly cancelled: readonly QueueEntry[];
  readonly urgent: readonly QueueEntry[];
  readonly next: readonly QueueEntry[];
  readonly contacted: readonly QueueEntry[];
  readonly done: readonly QueueEntry[];
} {
  const cancelled: QueueEntry[] = [];
  const urgent: QueueEntry[] = [];
  const next: QueueEntry[] = [];
  const contacted: QueueEntry[] = [];
  const done: QueueEntry[] = [];
  for (const entry of entries) {
    if (!matchesSubFilter(entry.item.category, filter)) continue;
    if (entry.status === 'contactado') contacted.push(entry);
    else if (entry.status === 'atendido') done.push(entry);
    else if (entry.origin === 'next') next.push(entry);
    else if (entry.item.category === 'cancelacion' || entry.item.graceState === 'grace_expired') {
      cancelled.push(entry);
    } else urgent.push(entry);
  }
  return { cancelled, urgent, next, contacted, done };
}

/** Computes Hito 1 progress bar stats strictly over urgent-origin items. */
export function computeUrgentProgress(entries: readonly QueueEntry[]): UrgentProgress {
  let total = 0;
  let completed = 0;
  let urgentPending = 0;
  for (const entry of entries) {
    if (entry.origin !== 'urgent') continue;
    total += 1;
    if (entry.status === 'pendiente') urgentPending += 1;
    else completed += 1;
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

/** Human-readable original reason label shown in Contactados and policy follow-up rows. */
export function originalReasonLabel(item: AttentionTaskItem): string {
  switch (item.category) {
    case 'rechazo':
      return item.shortTag === 'Rechazo' ? REJECTED_PAYMENT_TAG : item.shortTag;
    case 'cancelacion':
      return 'Cancelada';
    case 'renovacion':
      return item.shortTag.startsWith('Renueva') ? item.shortTag : `Renovación · ${item.shortTag}`;
    case 'cobranza':
      if (isGraceReasonLabel(item.shortTag) || isGraceExpiredReasonLabel(item.shortTag)) {
        return item.shortTag;
      }
      return item.shortTag === 'Cobranza' ? 'Cobranza' : `Cobranza · ${item.shortTag}`;
    case 'bot':
      return item.shortTag;
  }
}

const CATEGORY_INFO: Record<AttentionTaskItem['category'], string> = {
  rechazo: 'La aseguradora reportó un cobro domiciliado rechazado.',
  cancelacion: 'La aseguradora reportó una cancelación o una póliza no renovable.',
  renovacion: 'La etiqueta indica cuándo vence o cuánto lleva vencida la póliza.',
  cobranza: 'El agente debe dar seguimiento a este recibo. La etiqueta indica su plazo.',
  bot: 'La conversación de WhatsApp requiere atención del agente.',
};

/** Hover explanation shared by Por atender and the client drawer's Pólizas tab. */
export function followupStatusInfo(entry: QueueEntry): string {
  const reason = originalReasonLabel(entry.item);
  if (entry.status === 'contactado') {
    return `Cliente contactado (${reason}). Sigue pendiente hasta marcarlo como atendido en la ficha o confirmarse resuelto en un reporte.`;
  }
  if (entry.status === 'atendido') {
    return `Marcaste este caso (${reason}) como atendido. Puede volver si requiere seguimiento.`;
  }
  if (
    (entry.item.category === 'cobranza' || entry.item.category === 'rechazo') &&
    (entry.item.graceState === 'in_grace' || entry.item.graceState === 'grace_expired')
  ) {
    return formatReceiptGraceInfo({
      kind: entry.item.category,
      graceState: entry.item.graceState,
      daysUntil: entry.item.daysUntil,
      graceDaysLeft: entry.item.graceDaysLeft ?? null,
      graceEnd: entry.item.graceEnd ?? null,
      hasZeroGrace: entry.item.hasZeroGrace,
    });
  }
  if (entry.item.category !== 'bot') return CATEGORY_INFO[entry.item.category];
  switch (entry.item.shortTag) {
    case 'Te busca':
      return 'El cliente necesita hablar con un agente.';
    case 'Por cotizar':
      return 'El bot terminó la captura. El agente puede preparar la cotización.';
    case 'Bot en pausa':
      return 'El bot está en pausa. Revisa si el cliente necesita respuesta.';
    default:
      return CATEGORY_INFO.bot;
  }
}

/** Concise receipt/case subtitle used when a policy or client has multiple pending items. */
export function pendingItemDetail(item: AttentionTaskItem): string | null {
  const parts: string[] = [];
  if (
    item.externalFolio !== undefined &&
    item.externalFolio !== null &&
    item.externalFolio !== ''
  ) {
    const folio = item.externalFolio;
    parts.push(`Recibo ${folio.length > 6 ? `…${folio.slice(-6)}` : folio}`);
  }
  if (item.amountSummary !== null && item.amountSummary !== '') {
    parts.push(item.amountSummary);
  }
  return parts.length > 0 ? parts.join(' · ') : null;
}

/** Returns keys of receipt items whose client/policy has more than one pending receipt in the queue. */
export function duplicateReceiptKeys(entries: readonly QueueEntry[]): ReadonlySet<string> {
  const counts = new Map<string, number>();
  for (const { item } of entries) {
    if (item.externalFolio == null) continue;
    const groupKey = `${item.policyId ?? item.policyNumber ?? item.contactId ?? ''}:${item.category}`;
    counts.set(groupKey, (counts.get(groupKey) ?? 0) + 1);
  }
  const duplicates = new Set<string>();
  for (const { item } of entries) {
    if (item.externalFolio == null) continue;
    const groupKey = `${item.policyId ?? item.policyNumber ?? item.contactId ?? ''}:${item.category}`;
    if ((counts.get(groupKey) ?? 0) > 1) duplicates.add(item.itemKey);
  }
  return duplicates;
}

/** Extracts the client's first name for calm Spanish greetings and toast copy. */
export function firstNameOf(fullName: string): string {
  const trimmed = fullName.trim();
  if (trimmed === '') return 'Hola';
  return trimmed.split(/\s+/)[0] ?? trimmed;
}

/** Builds a warm, carrier-truthful Spanish WhatsApp message tailored to the task category. */
export function buildWhatsAppMessage(item: AttentionTaskItem): string {
  const first = firstNameOf(item.clientName);
  const hello =
    item.clientName.trim() === '' ? '¡Hola! ¿Cómo estás?' : `¡Hola ${first}! ¿Cómo estás?`;
  const policy = item.policySummary !== '' ? `tu póliza ${item.policySummary}` : 'tu póliza';
  switch (item.category) {
    case 'rechazo':
      if (item.graceState === 'in_grace') {
        return `${hello} La aseguradora me avisó que no pasó el cobro de ${policy}. No te preocupes, sigue vigente y todavía estamos a tiempo de arreglarlo. ¿Te ayudo a revisarlo hoy?`;
      }
      if (item.graceState === 'grace_expired') {
        return `${hello} La aseguradora me avisó que no pasó el cobro de ${policy} y ya se terminó el plazo para pagar. Me gustaría ayudarte a reactivarla. ¿Tienes un momento para verlo?`;
      }
      return `${hello} La aseguradora me avisó que no pasó el cobro de ${policy}. ¿Lo revisamos juntos? Es rápido.`;
    case 'renovacion':
      return `${hello} Ya se acerca la fecha para renovar ${policy}. Si quieres, revisamos juntos las opciones para que no te quedes sin cobertura.`;
    case 'cobranza':
      if (item.graceState === 'in_grace') {
        return `${hello} ${capitalize(policy)} tiene un pago pendiente. Sigue vigente, pero conviene pagarlo pronto para que no se cancele. ¿Te paso los datos?`;
      }
      if (item.graceState === 'grace_expired') {
        return `${hello} Se venció el plazo de pago de ${policy} y por ahora quedó sin cobertura. Me gustaría ayudarte a reactivarla. ¿Lo vemos juntos?`;
      }
      return `${hello} Solo para recordarte que tienes un pago pendiente de ${policy}. ¿Te paso los datos para que sea más fácil?`;
    case 'cancelacion':
      return `${hello} Me llegó un aviso de cancelación de ${policy}. Quiero asegurarme de que no te quedes sin cobertura. ¿Platicamos hoy?`;
    case 'bot':
      return `${hello} Ya vi tu mensaje, gracias por escribirme. ¿En qué te puedo ayudar?`;
  }
}

const capitalize = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/** Builds an external `https://wa.me/...` link for an item with valid WhatsApp digits, or null. */
export function buildWhatsAppUrl(item: AttentionTaskItem, template?: string | null): string | null {
  if (item.waDigits === null || item.waDigits === '') return null;
  const customText = renderWhatsAppTemplate(template ?? '', {
    nombre: item.clientName.trim() === '' ? '' : firstNameOf(item.clientName),
    cliente: item.clientName.trim(),
    poliza: item.policySummary,
    numero_poliza: item.policyNumber ?? '',
  });
  const text = customText === '' ? buildWhatsAppMessage(item) : customText;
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
    policy: null,
  };
}
