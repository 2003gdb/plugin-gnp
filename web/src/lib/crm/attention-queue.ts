// Pure Momento 2 attention queue builder: computes Hito 1 (urgent), Hito 2 (next), and Hito 3 (done)
// from append-only carrier observations, portfolio policies, agent follow-ups, and optional bot cases.
// Zero I/O, deterministic on `today`, never includes silent on-track domiciled receipts.
import type { CarrierReportKind } from '@/lib/carrier-import/types';
import { normalizePhoneE164, toWhatsAppUrlDigits } from '@/lib/carrier-import/phone';
import { REASON_LABEL, type Reason } from './attention-reasons';
import {
  calendarDaysBetween,
  deduplicateLatestReceipts,
  deduplicateLatestRenewals,
  mexicoToday,
  RENEWAL_WINDOW_DAYS,
  URGENT_RENEWAL_DAYS,
  type ReceiptObservationSummary,
  type RenewalObservationSummary,
} from './carrier-status';
import { formatPolicyNumber } from './policy-number';

export type FollowupStatus = 'pendiente' | 'contactado' | 'atendido';
export type AttentionMilestone = 'urgent' | 'next' | 'contacted' | 'done';
export type AttentionCategory = 'rechazo' | 'renovacion' | 'cobranza' | 'cancelacion' | 'bot';
export type AttentionTone = 'red' | 'amber' | 'blue' | 'green';

export interface AttentionTaskItem {
  readonly itemKey: string;
  readonly milestone: AttentionMilestone;
  readonly baseMilestone: 'urgent' | 'next';
  readonly followupStatus: FollowupStatus;
  readonly category: AttentionCategory;
  readonly contactId: string | null;
  readonly policyId: string | null;
  readonly policyNumber?: string | null | undefined;
  readonly externalFolio?: string | null | undefined;
  readonly clientName: string;
  readonly phone: string | null;
  readonly waDigits: string | null;
  readonly shortTag: string;
  readonly tone: AttentionTone;
  readonly policySummary: string;
  readonly amountSummary: string | null;
  readonly suggestedSnoozeDays: number;
  readonly contactedAt: string | null;
  readonly resolvedAt?: string | null | undefined;
  readonly snoozeUntil: string | null;
  readonly daysUntil: number | null;
  readonly previousPremiumCentavos?: number | null | undefined;
  readonly newPremiumCentavos?: number | null | undefined;
  readonly renewalStatus?: string | null | undefined;
  readonly conversationId?: string | undefined;
}

export interface UploadFreshness {
  readonly lastUploadAt: string | null;
  readonly uploadsByKind: Readonly<Partial<Record<CarrierReportKind, string>>>;
  readonly daysSinceLastUpload: number | null;
  readonly isStale: boolean;
  readonly hasAnyUpload: boolean;
}

export interface AttentionQueue {
  readonly urgent: readonly AttentionTaskItem[];
  readonly next: readonly AttentionTaskItem[];
  readonly contacted: readonly AttentionTaskItem[];
  readonly done: readonly AttentionTaskItem[];
  readonly freshness: UploadFreshness;
  readonly counts: {
    readonly urgent: number;
    readonly next: number;
    readonly contacted: number;
    readonly done: number;
  };
  readonly hasBotEngine: boolean;
}

export interface QueueUploadRow {
  readonly report_kind: CarrierReportKind;
  readonly uploaded_at: string;
}

export interface QueueReceiptRow extends ReceiptObservationSummary {
  readonly carrier: string;
  readonly line: string | null;
  readonly client_name: string;
  readonly amount_centavos: number;
  readonly currency: string;
  readonly raw_carrier_status: string | null;
  readonly paid_on: string | null;
  readonly cancelled_on: string | null;
}

export interface QueueRenewalRow extends RenewalObservationSummary {
  readonly carrier: string;
  readonly line: string;
  readonly client_name: string;
  readonly vehicle_description: string | null;
  readonly rejection_reason: string | null;
  readonly start_on: string;
  readonly payment_frequency: string | null;
  readonly channel: 'bank_debit' | 'agent_collection' | 'unknown';
  readonly previous_premium_centavos: number | null;
  readonly new_premium_centavos: number | null;
}

export interface QueuePolicyRow {
  readonly id: string;
  readonly insurer: string;
  readonly policy_number: string | null;
  readonly previous_policy_number: string | null;
  readonly renewal_policy_number: string | null;
  readonly line: string | null;
  readonly end_on: string | null;
  readonly cancelled: boolean;
  readonly cancel_date: string | null;
  readonly payment_frequency: string | null;
  readonly total_premium: number | null;
}

export interface QueuePolicyPersonRow {
  readonly policy_id: string;
  readonly contact_id: string;
  readonly role: string;
}

export interface QueueContactRow {
  readonly id: string;
  readonly name: string;
  readonly phone: string | null;
  readonly wa_id: string | null;
}

export interface QueueFollowupRow {
  readonly item_key: string;
  readonly contact_id: string;
  readonly policy_id: string | null;
  readonly reason: string;
  readonly status?: 'contactado' | 'atendido' | undefined;
  readonly contacted_at: string;
  readonly resolved_at?: string | null | undefined;
  readonly snooze_until: string | null;
  readonly undone_at: string | null;
}

export interface QueueBotCaseRow {
  readonly conversationId: string;
  readonly contactId: string | null;
  readonly clientName: string;
  readonly phone: string | null;
  readonly reason: Reason;
  readonly since: string | null;
}

export interface BuildAttentionQueueInput {
  readonly today?: string | undefined;
  readonly uploads: readonly QueueUploadRow[];
  readonly receipts: readonly QueueReceiptRow[];
  readonly renewals: readonly QueueRenewalRow[];
  readonly policies: readonly QueuePolicyRow[];
  readonly policyPeople: readonly QueuePolicyPersonRow[];
  readonly contacts: readonly QueueContactRow[];
  readonly followups: readonly QueueFollowupRow[];
  readonly hasBotEngine: boolean;
  readonly botCases?: readonly QueueBotCaseRow[] | undefined;
}

interface CandidateTask {
  readonly item: AttentionTaskItem;
  readonly latestObservedAt: string | null;
  readonly endOn: string | null;
}

interface PolicyIndex {
  readonly policyByNumber: ReadonlyMap<string, QueuePolicyRow>;
  readonly contactByPolicyId: ReadonlyMap<string, QueueContactRow>;
  readonly renewedNumbers: ReadonlySet<string>;
}

interface CancellationSummary {
  readonly carrier: string;
  readonly line: string | null;
  readonly clientName: string;
  readonly amountCentavos: number | null;
  readonly currency: string;
  readonly observedAt: string;
}

const STALE_UPLOAD_DAYS = 7;
const AGENT_COLLECTION_URGENT_DAYS = 3;
const AGENT_COLLECTION_NEXT_DAYS = 15;

const LINE_LABELS: Readonly<Record<string, string>> = {
  autos: 'Autos',
  vida: 'Vida',
  gastos_medicos: 'Gastos médicos',
  hogar: 'Hogar',
  danos: 'Daños',
  otro: 'Seguro',
};

const CARRIER_LABELS: Readonly<Record<string, string>> = {
  gnp: 'GNP',
  qualitas: 'Quálitas',
  axa: 'AXA',
  chubb: 'Chubb',
  mapfre: 'MAPFRE',
  hdi: 'HDI',
  zurich: 'Zurich',
};

const mxnFormatter = new Intl.NumberFormat('es-MX', {
  style: 'currency',
  currency: 'MXN',
  maximumFractionDigits: 2,
});

function formatCentavos(centavos: number | null, currency = 'MXN'): string | null {
  if (centavos === null) return null;
  const amount = centavos / 100;
  if (currency.toUpperCase() === 'MXN') return mxnFormatter.format(amount);
  return `${amount.toLocaleString('es-MX', { maximumFractionDigits: 2 })} ${currency.toUpperCase()}`;
}

function carrierLabel(carrier: string): string {
  return CARRIER_LABELS[carrier.toLowerCase()] ?? carrier.toUpperCase();
}

function formatPolicySummary(input: {
  readonly insurer: string;
  readonly line: string | null;
  readonly policyNumber: string | null;
}): string {
  const line = input.line !== null ? (LINE_LABELS[input.line] ?? input.line) : null;
  const number = input.policyNumber === null ? null : formatPolicyNumber(input.policyNumber);
  return [input.insurer, line, number]
    .filter((part): part is string => part !== null && part !== '')
    .join(' · ');
}

function resolveContactPhone(contact: QueueContactRow | undefined): {
  readonly phone: string | null;
  readonly waDigits: string | null;
} {
  const raw = contact?.phone ?? contact?.wa_id ?? null;
  if (raw === null || raw.trim() === '') return { phone: null, waDigits: null };
  const normalized = normalizePhoneE164(raw);
  if (!normalized.ok) return { phone: raw, waDigits: null };
  const digits = toWhatsAppUrlDigits(normalized.value);
  return { phone: normalized.value, waDigits: digits !== '' ? digits : null };
}

function computeFreshness(uploads: readonly QueueUploadRow[], today: string): UploadFreshness {
  const byKind: Partial<Record<CarrierReportKind, string>> = {};
  let lastUploadAt: string | null = null;
  for (const u of uploads) {
    const existing = byKind[u.report_kind];
    if (existing === undefined || u.uploaded_at > existing) byKind[u.report_kind] = u.uploaded_at;
    if (lastUploadAt === null || u.uploaded_at > lastUploadAt) lastUploadAt = u.uploaded_at;
  }
  const daysSinceLastUpload =
    lastUploadAt === null
      ? null
      : Math.max(0, calendarDaysBetween(mexicoToday(new Date(lastUploadAt)), today));
  return {
    lastUploadAt,
    uploadsByKind: byKind,
    daysSinceLastUpload,
    isStale: daysSinceLastUpload !== null && daysSinceLastUpload > STALE_UPLOAD_DAYS,
    hasAnyUpload: lastUploadAt !== null,
  };
}

function indexContactsByPolicy(
  policyPeople: readonly QueuePolicyPersonRow[],
  contacts: readonly QueueContactRow[],
): Map<string, QueueContactRow> {
  const contactById = new Map(contacts.map((c) => [c.id, c]));
  const contactByPolicyId = new Map<string, QueueContactRow>();
  for (const link of policyPeople) {
    const contact = contactById.get(link.contact_id);
    if (contact === undefined) continue;
    if (link.role === 'contratante' || !contactByPolicyId.has(link.policy_id)) {
      contactByPolicyId.set(link.policy_id, contact);
    }
  }
  return contactByPolicyId;
}

function buildPolicyIndex(
  policies: readonly QueuePolicyRow[],
  policyPeople: readonly QueuePolicyPersonRow[],
  contacts: readonly QueueContactRow[],
): PolicyIndex {
  const policyByNumber = new Map<string, QueuePolicyRow>();
  const renewedNumbers = new Set<string>();
  for (const p of policies) {
    const num = p.policy_number ?? '';
    if (num !== '' && !policyByNumber.has(num)) policyByNumber.set(num, p);
    const prev = p.previous_policy_number ?? '';
    if (prev !== '') renewedNumbers.add(prev);
  }
  return {
    policyByNumber,
    contactByPolicyId: indexContactsByPolicy(policyPeople, contacts),
    renewedNumbers,
  };
}

function formatRenewalShortTag(days: number): string {
  if (days < 0) return `Vencida ${String(Math.abs(days))}d`;
  if (days === 0) return 'Renueva hoy';
  if (days === 1) return 'Renueva mañana';
  return `Renueva en ${String(days)}d`;
}

function formatCollectionShortTag(days: number): string {
  if (days < 0) return `Vencido ${String(Math.abs(days))}d`;
  if (days === 0) return 'Vence hoy';
  if (days === 1) return 'Pago mañana';
  return `Pago en ${String(days)}d`;
}

interface ResolvedTarget {
  readonly policyId: string | null;
  readonly contactId: string | null;
  readonly clientName: string;
  readonly phone: string | null;
  readonly waDigits: string | null;
  readonly policySummary: string;
}

function resolvePolicyTarget(input: {
  readonly policy: QueuePolicyRow | undefined;
  readonly index: PolicyIndex;
  readonly fallbackClientName: string;
  readonly fallbackCarrier: string;
  readonly line: string | null;
  readonly policyNumber: string | null;
}): ResolvedTarget {
  const { policy, index, fallbackClientName, fallbackCarrier, line, policyNumber } = input;
  const contact = policy !== undefined ? index.contactByPolicyId.get(policy.id) : undefined;
  const { phone, waDigits } = resolveContactPhone(contact);
  const insurer = policy !== undefined ? policy.insurer : carrierLabel(fallbackCarrier);
  const resolvedLine = line ?? (policy !== undefined ? policy.line : null);
  return {
    policyId: policy !== undefined ? policy.id : null,
    contactId: contact !== undefined ? contact.id : null,
    clientName: contact !== undefined ? contact.name : fallbackClientName,
    phone,
    waDigits,
    policySummary: formatPolicySummary({ insurer, line: resolvedLine, policyNumber }),
  };
}

function resolveReceiptTarget(obs: QueueReceiptRow, index: PolicyIndex): ResolvedTarget {
  return resolvePolicyTarget({
    policy: index.policyByNumber.get(obs.policy_number),
    index,
    fallbackClientName: obs.client_name,
    fallbackCarrier: obs.carrier,
    line: obs.line,
    policyNumber: obs.policy_number,
  });
}

function buildRejectionCandidate(
  obs: QueueReceiptRow,
  target: ResolvedTarget,
  today: string,
): CandidateTask {
  const days = obs.period_start !== null ? calendarDaysBetween(today, obs.period_start) : null;
  return {
    latestObservedAt: obs.observed_at,
    endOn: null,
    item: {
      itemKey: `rechazo:${obs.policy_number}:${obs.external_folio}`,
      milestone: 'urgent',
      baseMilestone: 'urgent',
      followupStatus: 'pendiente',
      category: 'rechazo',
      ...target,
      policyNumber: obs.policy_number,
      externalFolio: obs.external_folio,
      shortTag: 'Rechazo',
      tone: 'red',
      amountSummary: formatCentavos(obs.amount_centavos, obs.currency),
      suggestedSnoozeDays: 2,
      contactedAt: null,
      resolvedAt: null,
      snoozeUntil: null,
      daysUntil: days,
    },
  };
}

function buildCollectionCandidate(
  obs: QueueReceiptRow,
  target: ResolvedTarget,
  today: string,
): CandidateTask | null {
  if (obs.period_start === null) return null;
  const days = calendarDaysBetween(today, obs.period_start);
  if (days > AGENT_COLLECTION_NEXT_DAYS) return null;
  const isUrgent = days <= AGENT_COLLECTION_URGENT_DAYS;
  return {
    latestObservedAt: obs.observed_at,
    endOn: null,
    item: {
      itemKey: `cobranza:${obs.policy_number}:${obs.external_folio}`,
      milestone: isUrgent ? 'urgent' : 'next',
      baseMilestone: isUrgent ? 'urgent' : 'next',
      followupStatus: 'pendiente',
      category: 'cobranza',
      ...target,
      policyNumber: obs.policy_number,
      externalFolio: obs.external_folio,
      shortTag: formatCollectionShortTag(days),
      tone: isUrgent ? 'red' : 'amber',
      amountSummary: formatCentavos(obs.amount_centavos, obs.currency),
      suggestedSnoozeDays: isUrgent ? 2 : 7,
      contactedAt: null,
      resolvedAt: null,
      snoozeUntil: null,
      daysUntil: days,
    },
  };
}

function buildReceiptCandidate(
  obs: QueueReceiptRow,
  index: PolicyIndex,
  today: string,
): CandidateTask | null {
  if (obs.report_kind !== 'pending_receipts' || obs.is_additional_contribution) return null;
  if (obs.channel === 'bank_debit' && obs.carrier_status === 'rechazado') {
    return buildRejectionCandidate(obs, resolveReceiptTarget(obs, index), today);
  }
  if (obs.channel === 'agent_collection') {
    return buildCollectionCandidate(obs, resolveReceiptTarget(obs, index), today);
  }
  return null;
}

function upsertCancellation(
  map: Map<string, CancellationSummary>,
  policyNumber: string,
  entry: CancellationSummary,
): void {
  const prev = map.get(policyNumber);
  if (prev === undefined || entry.observedAt > prev.observedAt) {
    map.set(policyNumber, entry);
  }
}

function collectCancelledPolicies(
  latestReceipts: ReadonlyMap<string, QueueReceiptRow>,
  latestRenewals: ReadonlyMap<string, QueueRenewalRow>,
  policiesWithActivePending: ReadonlySet<string>,
): Map<string, CancellationSummary> {
  const cancelByPolicy = new Map<string, CancellationSummary>();
  for (const obs of latestReceipts.values()) {
    const isCancelled = obs.report_kind === 'cancelled_receipts' && !obs.is_additional_contribution;
    if (!isCancelled || policiesWithActivePending.has(obs.policy_number)) continue;
    upsertCancellation(cancelByPolicy, obs.policy_number, {
      carrier: obs.carrier,
      line: obs.line,
      clientName: obs.client_name,
      amountCentavos: obs.amount_centavos,
      currency: obs.currency,
      observedAt: obs.observed_at,
    });
  }
  for (const ren of latestRenewals.values()) {
    if (ren.renewal_status !== 'cancelada_no_renovable') continue;
    if (policiesWithActivePending.has(ren.policy_number)) continue;
    upsertCancellation(cancelByPolicy, ren.policy_number, {
      carrier: ren.carrier,
      line: ren.line,
      clientName: ren.client_name,
      amountCentavos: ren.previous_premium_centavos,
      currency: 'MXN',
      observedAt: ren.observed_at,
    });
  }
  return cancelByPolicy;
}

function collectCancellationCandidates(input: {
  readonly latestReceipts: ReadonlyMap<string, QueueReceiptRow>;
  readonly latestRenewals: ReadonlyMap<string, QueueRenewalRow>;
  readonly policiesWithActivePending: ReadonlySet<string>;
  readonly index: PolicyIndex;
}): { readonly candidates: CandidateTask[]; readonly cancelledPolicyNumbers: Set<string> } {
  const cancelByPolicy = collectCancelledPolicies(
    input.latestReceipts,
    input.latestRenewals,
    input.policiesWithActivePending,
  );
  const candidates: CandidateTask[] = [];
  const cancelledPolicyNumbers = new Set<string>();
  for (const [policyNumber, info] of cancelByPolicy) {
    cancelledPolicyNumbers.add(policyNumber);
    if (input.index.policyByNumber.get(policyNumber)?.cancelled === true) continue;
    const target = resolvePolicyTarget({
      policy: input.index.policyByNumber.get(policyNumber),
      index: input.index,
      fallbackClientName: info.clientName,
      fallbackCarrier: info.carrier,
      line: info.line,
      policyNumber,
    });
    candidates.push({
      latestObservedAt: info.observedAt,
      endOn: null,
      item: {
        itemKey: `cancelacion:${policyNumber}`,
        milestone: 'urgent',
        baseMilestone: 'urgent',
        followupStatus: 'pendiente',
        category: 'cancelacion',
        ...target,
        policyNumber,
        shortTag: 'Cancelado',
        tone: 'red',
        amountSummary: formatCentavos(info.amountCentavos, info.currency),
        suggestedSnoozeDays: 2,
        contactedAt: null,
        resolvedAt: null,
        snoozeUntil: null,
        daysUntil: null,
      },
    });
  }
  return { candidates, cancelledPolicyNumbers };
}

function isNonEmpty(value: string | null | undefined): boolean {
  return typeof value === 'string' && value !== '';
}

interface RenewalEligibilityInput {
  readonly policy: QueuePolicyRow | undefined;
  readonly renewal: QueueRenewalRow | undefined;
  readonly policyNumber: string | null;
}

function isPolicyCancelledForRenewal(
  info: RenewalEligibilityInput,
  cancelledPolicyNumbers: ReadonlySet<string>,
): boolean {
  const { policy, renewal, policyNumber } = info;
  if (policy !== undefined && (policy.cancelled || policy.cancel_date !== null)) return true;
  if (renewal?.renewal_status === 'cancelada_no_renovable') return true;
  return policyNumber !== null && cancelledPolicyNumbers.has(policyNumber);
}

function isPolicyAlreadyRenewed(
  info: RenewalEligibilityInput,
  renewedNumbers: ReadonlySet<string>,
): boolean {
  const { policy, renewal, policyNumber } = info;
  if (policy !== undefined && isNonEmpty(policy.renewal_policy_number)) return true;
  if (
    renewal !== undefined &&
    (renewal.renewal_status === 'renovada' || isNonEmpty(renewal.renewed_policy_number))
  ) {
    return true;
  }
  return policyNumber !== null && renewedNumbers.has(policyNumber);
}

function resolvePolicyNumber(
  policy: QueuePolicyRow | undefined,
  renewal: QueueRenewalRow | undefined,
): string | null {
  if (policy !== undefined && policy.policy_number !== null) return policy.policy_number;
  return renewal !== undefined ? renewal.policy_number : null;
}

function resolveRenewalEndOn(
  policy: QueuePolicyRow | undefined,
  renewal: QueueRenewalRow | undefined,
): string | null {
  if (renewal !== undefined) return renewal.end_on;
  return policy !== undefined ? policy.end_on : null;
}

function renewalAmountCentavos(
  policy: QueuePolicyRow | undefined,
  renewal: QueueRenewalRow | undefined,
): number | null {
  if (renewal !== undefined) {
    if (renewal.new_premium_centavos !== null) return renewal.new_premium_centavos;
    if (renewal.previous_premium_centavos !== null) return renewal.previous_premium_centavos;
  }
  if (policy !== undefined && policy.total_premium !== null) {
    return Math.round(policy.total_premium * 100);
  }
  return null;
}

function renewalItemKey(
  policyNumber: string | null,
  policy: QueuePolicyRow | undefined,
  endOn: string,
): string {
  const idPart = policyNumber ?? (policy !== undefined ? policy.id : 'unknown');
  return `renovacion:${idPart}:${endOn}`;
}

function resolveRenewalMeta(renewal: QueueRenewalRow | undefined): Partial<AttentionTaskItem> {
  if (renewal === undefined) return {};
  return {
    previousPremiumCentavos: renewal.previous_premium_centavos,
    newPremiumCentavos: renewal.new_premium_centavos,
    renewalStatus: renewal.renewal_status,
  };
}

function resolveRenewalFallback(renewal: QueueRenewalRow | undefined): {
  readonly clientName: string;
  readonly carrier: string;
  readonly line: string | null;
  readonly observedAt: string | null;
} {
  if (renewal === undefined) {
    return { clientName: 'Sin nombre', carrier: 'gnp', line: null, observedAt: null };
  }
  return {
    clientName: renewal.client_name,
    carrier: renewal.carrier,
    line: renewal.line,
    observedAt: renewal.observed_at,
  };
}

function buildRenewalCandidate(input: {
  readonly policy: QueuePolicyRow | undefined;
  readonly renewal: QueueRenewalRow | undefined;
  readonly index: PolicyIndex;
  readonly cancelledPolicyNumbers: ReadonlySet<string>;
  readonly today: string;
}): CandidateTask | null {
  const { policy, renewal, index, cancelledPolicyNumbers, today } = input;
  const policyNumber = resolvePolicyNumber(policy, renewal);
  const eligibility = { policy, renewal, policyNumber };
  if (
    isPolicyCancelledForRenewal(eligibility, cancelledPolicyNumbers) ||
    isPolicyAlreadyRenewed(eligibility, index.renewedNumbers)
  ) {
    return null;
  }
  const endOn = resolveRenewalEndOn(policy, renewal);
  if (endOn === null) return null;
  const days = calendarDaysBetween(today, endOn);
  if (days > RENEWAL_WINDOW_DAYS) return null;

  const isUrgent = days <= URGENT_RENEWAL_DAYS;
  const fallback = resolveRenewalFallback(renewal);
  const target = resolvePolicyTarget({
    policy,
    index,
    fallbackClientName: fallback.clientName,
    fallbackCarrier: fallback.carrier,
    line: fallback.line,
    policyNumber,
  });
  return {
    latestObservedAt: fallback.observedAt,
    endOn,
    item: {
      itemKey: renewalItemKey(policyNumber, policy, endOn),
      milestone: isUrgent ? 'urgent' : 'next',
      baseMilestone: isUrgent ? 'urgent' : 'next',
      followupStatus: 'pendiente',
      category: 'renovacion',
      ...target,
      policyNumber,
      shortTag: formatRenewalShortTag(days),
      tone: isUrgent ? 'red' : 'amber',
      amountSummary: formatCentavos(renewalAmountCentavos(policy, renewal)),
      suggestedSnoozeDays: isUrgent ? 3 : 7,
      contactedAt: null,
      resolvedAt: null,
      snoozeUntil: null,
      daysUntil: days,
      ...resolveRenewalMeta(renewal),
    },
  };
}

function collectRenewalCandidates(input: {
  readonly policies: readonly QueuePolicyRow[];
  readonly latestRenewals: ReadonlyMap<string, QueueRenewalRow>;
  readonly index: PolicyIndex;
  readonly cancelledPolicyNumbers: ReadonlySet<string>;
  readonly today: string;
}): CandidateTask[] {
  const { policies, latestRenewals, index, cancelledPolicyNumbers, today } = input;
  const candidates: CandidateTask[] = [];
  const handledNumbers = new Set<string>();

  for (const policy of policies) {
    const number = policy.policy_number;
    const renewal = number !== null ? latestRenewals.get(number) : undefined;
    if (number !== null) handledNumbers.add(number);
    const candidate = buildRenewalCandidate({
      policy,
      renewal,
      index,
      cancelledPolicyNumbers,
      today,
    });
    if (candidate !== null) candidates.push(candidate);
  }

  for (const [policyNumber, renewal] of latestRenewals) {
    if (handledNumbers.has(policyNumber)) continue;
    const candidate = buildRenewalCandidate({
      policy: undefined,
      renewal,
      index,
      cancelledPolicyNumbers,
      today,
    });
    if (candidate !== null) candidates.push(candidate);
  }
  return candidates;
}

function buildBotCandidate(row: QueueBotCaseRow): CandidateTask {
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

function routeCandidatesToMilestones(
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

function collectReceiptCandidates(
  latestReceipts: ReadonlyMap<string, QueueReceiptRow>,
  index: PolicyIndex,
  today: string,
): { readonly candidates: CandidateTask[]; readonly policiesWithActivePending: Set<string> } {
  const policiesWithActivePending = new Set<string>();
  const candidates: CandidateTask[] = [];
  for (const obs of latestReceipts.values()) {
    if (obs.report_kind === 'pending_receipts' && !obs.is_additional_contribution) {
      policiesWithActivePending.add(obs.policy_number);
    }
    const candidate = buildReceiptCandidate(obs, index, today);
    if (candidate !== null) candidates.push(candidate);
  }
  return { candidates, policiesWithActivePending };
}

/**
 * Pure Momento 2 attention queue builder.
 * Computes Hito 1 (`urgent`), Hito 2 (`next`), and Hito 3 (`done`) with strict carrier truth rules.
 */
export function buildAttentionQueue(input: BuildAttentionQueueInput): AttentionQueue {
  const today = input.today ?? mexicoToday();
  const freshness = computeFreshness(input.uploads, today);
  const latestReceipts = deduplicateLatestReceipts(input.receipts);
  const latestRenewals = deduplicateLatestRenewals(input.renewals);
  const index = buildPolicyIndex(input.policies, input.policyPeople, input.contacts);

  const { candidates: receiptCandidates, policiesWithActivePending } = collectReceiptCandidates(
    latestReceipts,
    index,
    today,
  );
  const { candidates: cancelCandidates, cancelledPolicyNumbers } = collectCancellationCandidates({
    latestReceipts,
    latestRenewals,
    policiesWithActivePending,
    index,
  });
  const renewalCandidates = collectRenewalCandidates({
    policies: input.policies,
    latestRenewals,
    index,
    cancelledPolicyNumbers,
    today,
  });
  const botCandidates = input.hasBotEngine ? (input.botCases ?? []).map(buildBotCandidate) : [];

  const { urgent, next, contacted, done } = routeCandidatesToMilestones(
    [...receiptCandidates, ...cancelCandidates, ...renewalCandidates, ...botCandidates],
    input.followups,
    today,
  );

  return {
    urgent,
    next,
    contacted,
    done,
    freshness,
    counts: {
      urgent: urgent.length,
      next: next.length,
      contacted: contacted.length,
      done: done.length,
    },
    hasBotEngine: input.hasBotEngine,
  };
}
