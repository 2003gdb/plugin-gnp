// Unified Mexico City calendar helpers and honest 4-state portfolio classification.
// Pure functions: zero I/O, browser-safe (no server/Excel dependencies), deterministic on `today`.

export const MEXICO_TIME_ZONE = 'America/Mexico_City';

/** Unified renewal horizon across CRM table, attention queue, and finance reports. */
export const RENEWAL_WINDOW_DAYS = 45;

/** Policies renewing within this many days (or past due) escalate to urgent attention. */
export const URGENT_RENEWAL_DAYS = 7;

const AGENT_COLLECTION_URGENT_DAYS = 3;
const AGENT_COLLECTION_NEXT_DAYS = 15;
const MS_PER_DAY = 86_400_000;

const mexicoCalendar = new Intl.DateTimeFormat('sv-SE', { timeZone: MEXICO_TIME_ZONE });

/** Current calendar date (`YYYY-MM-DD`) in `America/Mexico_City`. */
export function mexicoToday(now: Date = new Date()): string {
  return mexicoCalendar.format(now);
}

/** Exact signed calendar day difference (`endIso - startIso`) on `YYYY-MM-DD` strings. */
export function calendarDaysBetween(startIso: string, endIso: string): number {
  const start = Date.parse(`${startIso}T00:00:00Z`);
  const end = Date.parse(`${endIso}T00:00:00Z`);
  return Math.round((end - start) / MS_PER_DAY);
}

/** Adds signed calendar days to a `YYYY-MM-DD` string and returns `YYYY-MM-DD`. */
export function addCalendarDays(isoDate: string, days: number): string {
  const date = new Date(`${isoDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** Honest 4-state client/policy classification (never infers 'pagado' from absence). */
export const PORTFOLIO_STATES = ['por_renovar', 'cancelada', 'bien', 'sin_datos'] as const;
export type PortfolioState = (typeof PORTFOLIO_STATES)[number];

/** Type guard for URL/query `estado` values. */
export function isPortfolioState(value: string | undefined): value is PortfolioState {
  return (
    value === 'por_renovar' || value === 'cancelada' || value === 'bien' || value === 'sin_datos'
  );
}

export interface PolicyStatusInput {
  readonly id?: string | undefined;
  readonly insurer?: string | null | undefined;
  readonly policy_number?: string | null | undefined;
  readonly renewal_policy_number?: string | null | undefined;
  readonly previous_policy_number?: string | null | undefined;
  readonly cancelled: boolean;
  readonly end_on: string | null;
  readonly cancel_ot?: string | null | undefined;
  readonly cancel_date?: string | null | undefined;
}

export interface ReceiptObservationSummary {
  readonly policy_number: string;
  readonly external_folio: string;
  readonly report_kind: 'pending_receipts' | 'paid_receipts' | 'cancelled_receipts';
  readonly channel: 'bank_debit' | 'agent_collection' | 'unknown';
  readonly carrier_status: string | null;
  readonly amount_centavos?: number | null | undefined;
  readonly currency?: string | undefined;
  readonly period_start: string | null;
  readonly period_end: string | null;
  readonly paid_on?: string | null | undefined;
  readonly cancelled_on?: string | null | undefined;
  readonly is_additional_contribution: boolean;
  readonly observed_at: string;
}

export interface RenewalObservationSummary {
  readonly policy_number: string;
  readonly renewal_status:
    'renovada' | 'sin_renovacion_agil' | 'cancelada_no_renovable' | 'por_renovar' | 'otro';
  readonly end_on: string;
  readonly renewed_policy_number?: string | null | undefined;
  readonly observed_at: string;
}

export interface CarrierPolicySnapshot {
  readonly receiptsByPolicy: ReadonlyMap<string, readonly ReceiptObservationSummary[]>;
  readonly renewalByPolicy: ReadonlyMap<string, RenewalObservationSummary>;
}

export interface PolicyClassification {
  readonly state: PortfolioState;
  /** Lower rank = higher urgency for global sorting. */
  readonly urgencyRank: number;
  /** Days until the driving event (negative = overdue/past due), or null. */
  readonly daysUntil: number | null;
  /** Short Spanish reason label for urgent/attention/cancelled rows, or null. */
  readonly reason: string | null;
}

export interface ClientClassification {
  readonly state: PortfolioState;
  readonly urgencyRank: number;
  readonly urgencyDays: number | null;
  readonly urgencyReason: string | null;
}

export const EMPTY_CARRIER_SNAPSHOT: CarrierPolicySnapshot = {
  receiptsByPolicy: new Map(),
  renewalByPolicy: new Map(),
};

const REPORT_KIND_TIE_PRIORITY: Readonly<Record<ReceiptObservationSummary['report_kind'], number>> =
  {
    pending_receipts: 1,
    cancelled_receipts: 2,
    paid_receipts: 3,
  };

function isNewerReceipt(
  candidate: ReceiptObservationSummary,
  current: ReceiptObservationSummary,
): boolean {
  if (candidate.observed_at !== current.observed_at) {
    return candidate.observed_at > current.observed_at;
  }
  return (
    REPORT_KIND_TIE_PRIORITY[candidate.report_kind] >= REPORT_KIND_TIE_PRIORITY[current.report_kind]
  );
}

/** Deduplicates append-only receipt observations by `external_folio`, keeping latest `observed_at`. */
export function deduplicateLatestReceipts<T extends ReceiptObservationSummary>(
  observations: readonly T[],
): Map<string, T> {
  const latest = new Map<string, T>();
  for (const obs of observations) {
    const prev = latest.get(obs.external_folio);
    if (prev === undefined || isNewerReceipt(obs, prev)) {
      latest.set(obs.external_folio, obs);
    }
  }
  return latest;
}

/** Deduplicates append-only renewal observations by `policy_number`, keeping latest `observed_at`. */
export function deduplicateLatestRenewals<T extends RenewalObservationSummary>(
  observations: readonly T[],
): Map<string, T> {
  const latest = new Map<string, T>();
  for (const obs of observations) {
    const prev = latest.get(obs.policy_number);
    if (prev === undefined || obs.observed_at >= prev.observed_at) {
      latest.set(obs.policy_number, obs);
    }
  }
  return latest;
}

/** Builds a policy-indexed snapshot from raw active (non-rolled-back) carrier observations. */
export function buildCarrierPolicySnapshot(
  receipts: readonly ReceiptObservationSummary[],
  renewals: readonly RenewalObservationSummary[],
): CarrierPolicySnapshot {
  const latestReceipts = deduplicateLatestReceipts(receipts);
  const receiptsByPolicy = new Map<string, ReceiptObservationSummary[]>();
  for (const obs of latestReceipts.values()) {
    const group = receiptsByPolicy.get(obs.policy_number);
    if (group === undefined) receiptsByPolicy.set(obs.policy_number, [obs]);
    else group.push(obs);
  }
  return {
    receiptsByPolicy,
    renewalByPolicy: deduplicateLatestRenewals(renewals),
  };
}

function formatRenewalTag(days: number): string {
  if (days < 0) return `Vencida ${String(Math.abs(days))}d`;
  if (days === 0) return 'Renueva hoy';
  if (days === 1) return 'Renueva mañana';
  return `Renueva en ${String(days)}d`;
}

function formatCollectionTag(days: number): string {
  if (days < 0) return `Vencido ${String(Math.abs(days))}d`;
  if (days === 0) return 'Vence hoy';
  if (days === 1) return 'Pago mañana';
  return `Pago en ${String(days)}d`;
}

function earliestDay(receipts: readonly ReceiptObservationSummary[], today: string): number | null {
  let minDays: number | null = null;
  for (const r of receipts) {
    if (r.period_start === null) continue;
    const days = calendarDaysBetween(today, r.period_start);
    if (minDays === null || days < minDays) minDays = days;
  }
  return minDays;
}

function hasNonEmptyString(value: string | null | undefined): boolean {
  return typeof value === 'string' && value !== '';
}

function isPolicyRenewed(
  policy: PolicyStatusInput,
  renewal: RenewalObservationSummary | undefined,
  renewedPolicyNumbers: ReadonlySet<string> | undefined,
): boolean {
  if (hasNonEmptyString(policy.renewal_policy_number)) return true;
  if (renewal !== undefined) {
    if (renewal.renewal_status === 'renovada') return true;
    if (hasNonEmptyString(renewal.renewed_policy_number)) return true;
  }
  const number = policy.policy_number;
  if (typeof number !== 'string' || renewedPolicyNumbers === undefined) return false;
  return renewedPolicyNumbers.has(number);
}

function isExplicitlyCancelled(
  policy: PolicyStatusInput,
  hasCancelledReceipt: boolean,
  isCancelledRenewal: boolean,
): boolean {
  if (policy.cancelled || hasCancelledReceipt || isCancelledRenewal) return true;
  return policy.cancel_date !== null && policy.cancel_date !== undefined;
}

function resolvePolicyEndOn(
  policy: PolicyStatusInput,
  renewal: RenewalObservationSummary | undefined,
): string | null {
  if (policy.end_on !== null) return policy.end_on;
  return renewal !== undefined ? renewal.end_on : null;
}

function classifyPendingIssues(
  activePending: readonly ReceiptObservationSummary[],
  today: string,
): PolicyClassification | null {
  const bankRejections = activePending.filter(
    (r) => r.channel === 'bank_debit' && r.carrier_status === 'rechazado',
  );
  if (bankRejections.length > 0) {
    return {
      state: 'por_renovar',
      urgencyRank: 10,
      daysUntil: earliestDay(bankRejections, today),
      reason: 'Rechazo',
    };
  }
  const agentPending = activePending.filter((r) => r.channel === 'agent_collection');
  const agentDays = earliestDay(agentPending, today);
  if (agentDays !== null && agentDays <= AGENT_COLLECTION_URGENT_DAYS) {
    return {
      state: 'por_renovar',
      urgencyRank: 25,
      daysUntil: agentDays,
      reason: formatCollectionTag(agentDays),
    };
  }
  if (agentDays !== null && agentDays <= AGENT_COLLECTION_NEXT_DAYS) {
    return {
      state: 'por_renovar',
      urgencyRank: 45,
      daysUntil: agentDays,
      reason: formatCollectionTag(agentDays),
    };
  }
  return null;
}

function classifyRenewalWindow(daysToEnd: number): PolicyClassification | null {
  if (daysToEnd <= URGENT_RENEWAL_DAYS) {
    return {
      state: 'por_renovar',
      urgencyRank: 20,
      daysUntil: daysToEnd,
      reason: formatRenewalTag(daysToEnd),
    };
  }
  if (daysToEnd <= RENEWAL_WINDOW_DAYS) {
    return {
      state: 'por_renovar',
      urgencyRank: 40,
      daysUntil: daysToEnd,
      reason: formatRenewalTag(daysToEnd),
    };
  }
  return null;
}

function pickMoreUrgent(
  a: PolicyClassification | null,
  b: PolicyClassification | null,
): PolicyClassification | null {
  if (a === null) return b;
  if (b === null) return a;
  if (a.urgencyRank !== b.urgencyRank) return a.urgencyRank < b.urgencyRank ? a : b;
  const daysA = a.daysUntil ?? Number.POSITIVE_INFINITY;
  const daysB = b.daysUntil ?? Number.POSITIVE_INFINITY;
  return daysA <= daysB ? a : b;
}

function classifyCancellationIfActive(input: {
  readonly policy: PolicyStatusInput;
  readonly activePendingCount: number;
  readonly receipts: readonly ReceiptObservationSummary[];
  readonly renewal: RenewalObservationSummary | undefined;
  readonly daysToEnd: number | null;
}): PolicyClassification | null {
  if (input.activePendingCount > 0) return null;
  const hasCancelledReceipt = input.receipts.some(
    (r) => r.report_kind === 'cancelled_receipts' && !r.is_additional_contribution,
  );
  const isCancelledRenewal = input.renewal?.renewal_status === 'cancelada_no_renovable';
  if (!isExplicitlyCancelled(input.policy, hasCancelledReceipt, isCancelledRenewal)) return null;
  return {
    state: 'cancelada',
    urgencyRank: hasCancelledReceipt || isCancelledRenewal ? 15 : 50,
    daysUntil: input.daysToEnd,
    reason: 'Cancelada',
  };
}

/**
 * Classifies one policy honestly into `por_renovar | cancelada | bien | sin_datos`.
 * - Never infers `'pagado'` or `'bien'` from absence of data.
 * - Never marks a policy `'cancelada'` if it still has active pending receipts.
 * - Policies without `end_on` and without carrier observations classify as `'sin_datos'`.
 */
export function classifyPolicy(input: {
  readonly policy: PolicyStatusInput;
  readonly receipts: readonly ReceiptObservationSummary[];
  readonly renewal: RenewalObservationSummary | undefined;
  readonly today: string;
  readonly renewedPolicyNumbers?: ReadonlySet<string> | undefined;
}): PolicyClassification {
  const { policy, receipts, renewal, today, renewedPolicyNumbers } = input;
  const activePending = receipts.filter(
    (r) => r.report_kind === 'pending_receipts' && !r.is_additional_contribution,
  );
  const endOn = resolvePolicyEndOn(policy, renewal);
  const daysToEnd = endOn !== null ? calendarDaysBetween(today, endOn) : null;

  const cancelled = classifyCancellationIfActive({
    policy,
    activePendingCount: activePending.length,
    receipts,
    renewal,
    daysToEnd,
  });
  if (cancelled !== null) return cancelled;

  const renewalIssue =
    daysToEnd !== null && !isPolicyRenewed(policy, renewal, renewedPolicyNumbers)
      ? classifyRenewalWindow(daysToEnd)
      : null;
  const drivingIssue = pickMoreUrgent(classifyPendingIssues(activePending, today), renewalIssue);
  if (drivingIssue !== null) return drivingIssue;

  const hasData = endOn !== null || receipts.length > 0 || renewal !== undefined;
  if (!hasData) return { state: 'sin_datos', urgencyRank: 200, daysUntil: null, reason: null };
  return { state: 'bien', urgencyRank: 100, daysUntil: daysToEnd, reason: null };
}

const STATE_PRECEDENCE: Readonly<Record<PortfolioState, number>> = {
  por_renovar: 0,
  cancelada: 1,
  bien: 2,
  sin_datos: 3,
};

function comparePolicyPriority(a: PolicyClassification, b: PolicyClassification): number {
  const stateDiff = STATE_PRECEDENCE[a.state] - STATE_PRECEDENCE[b.state];
  if (stateDiff !== 0) return stateDiff;
  if (a.urgencyRank !== b.urgencyRank) return a.urgencyRank - b.urgencyRank;
  const daysA = a.daysUntil ?? Number.POSITIVE_INFINITY;
  const daysB = b.daysUntil ?? Number.POSITIVE_INFINITY;
  return daysA - daysB;
}

/**
 * Classifies a client across all their policies.
 * Precedence: `por_renovar` > `cancelada` > `bien` > `sin_datos`.
 */
export function classifyClient(input: {
  readonly policies: readonly PolicyStatusInput[];
  readonly snapshot?: CarrierPolicySnapshot | undefined;
  readonly today: string;
}): ClientClassification {
  const { policies, today } = input;
  const snapshot = input.snapshot ?? EMPTY_CARRIER_SNAPSHOT;
  if (policies.length === 0) {
    return { state: 'sin_datos', urgencyRank: 200, urgencyDays: null, urgencyReason: null };
  }
  const renewedNumbers = new Set<string>();
  for (const p of policies) {
    if (p.previous_policy_number !== null && p.previous_policy_number !== undefined) {
      renewedNumbers.add(p.previous_policy_number);
    }
  }
  const classifications = policies.map((policy) => {
    const number = policy.policy_number ?? null;
    return classifyPolicy({
      policy,
      receipts: number !== null ? (snapshot.receiptsByPolicy.get(number) ?? []) : [],
      renewal: number !== null ? snapshot.renewalByPolicy.get(number) : undefined,
      today,
      renewedPolicyNumbers: renewedNumbers,
    });
  });
  classifications.sort(comparePolicyPriority);
  const top = classifications[0];
  if (top === undefined) {
    return { state: 'sin_datos', urgencyRank: 200, urgencyDays: null, urgencyReason: null };
  }
  return {
    state: top.state,
    urgencyRank: top.urgencyRank,
    urgencyDays: top.daysUntil,
    urgencyReason: top.reason,
  };
}

/** Global urgency comparator for client lists (most urgent & soonest days first). */
export function compareClientUrgency(
  a: { readonly urgencyRank: number; readonly urgencyDays: number | null; readonly name: string },
  b: { readonly urgencyRank: number; readonly urgencyDays: number | null; readonly name: string },
): number {
  if (a.urgencyRank !== b.urgencyRank) return a.urgencyRank - b.urgencyRank;
  const daysA = a.urgencyDays ?? Number.POSITIVE_INFINITY;
  const daysB = b.urgencyDays ?? Number.POSITIVE_INFINITY;
  if (daysA !== daysB) return daysA - daysB;
  return a.name.localeCompare(b.name, 'es-MX');
}
