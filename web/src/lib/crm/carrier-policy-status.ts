// Honest per-policy classification into `por_renovar | cancelada | bien | sin_datos`.
// Pure functions: zero I/O, browser-safe, deterministic on `today`.
import { calendarDaysBetween } from './carrier-calendar';
import {
  isAgentCollection,
  type PolicyCancellationSummary,
  type ReceiptObservationSummary,
  type RenewalObservationSummary,
} from './carrier-snapshot';
import { causeLabel } from './cancellation-cause';

/** Unified renewal horizon across CRM table, attention queue, and finance reports. */
export const RENEWAL_WINDOW_DAYS = 45;

/** Policies renewing within this many days (or past due) escalate to urgent attention. */
export const URGENT_RENEWAL_DAYS = 7;

const AGENT_COLLECTION_URGENT_DAYS = 3;
const AGENT_COLLECTION_NEXT_DAYS = 15;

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

export interface PolicyClassification {
  readonly state: PortfolioState;
  /** Lower rank = higher urgency for global sorting. */
  readonly urgencyRank: number;
  /** Days until the driving event (negative = overdue/past due), or null. */
  readonly daysUntil: number | null;
  /** Short Spanish reason label for urgent/attention/cancelled rows, or null. */
  readonly reason: string | null;
  /** Carrier-given cause for a policy cancellation (e.g. "Cancelada por falta de pago"). */
  readonly reasonDetail?: string | null | undefined;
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
  const agentPending = activePending.filter(isAgentCollection);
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
  readonly cancellation: PolicyCancellationSummary | undefined;
  readonly daysToEnd: number | null;
}): PolicyClassification | null {
  if (input.activePendingCount > 0) return null;
  const hasCancelledReceipt = input.receipts.some(
    (r) => r.report_kind === 'cancelled_receipts' && !r.is_additional_contribution,
  );
  const isCancelledRenewal = input.renewal?.renewal_status === 'cancelada_no_renovable';
  const reported = hasCancelledReceipt || input.cancellation !== undefined;
  if (!isExplicitlyCancelled(input.policy, reported, isCancelledRenewal)) return null;
  return {
    state: 'cancelada',
    urgencyRank: reported || isCancelledRenewal ? 15 : 50,
    daysUntil: input.daysToEnd,
    reason: 'Cancelada',
    reasonDetail:
      input.cancellation === undefined
        ? null
        : causeLabel(input.cancellation.cause_code, input.cancellation.cause_text),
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
  readonly cancellation?: PolicyCancellationSummary | undefined;
  readonly today: string;
  readonly renewedPolicyNumbers?: ReadonlySet<string> | undefined;
}): PolicyClassification {
  const { policy, receipts, cancellation, today, renewedPolicyNumbers } = input;
  const renewal =
    policy.end_on === null || (input.renewal !== undefined && input.renewal.end_on >= policy.end_on)
      ? input.renewal
      : undefined;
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
    cancellation,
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
