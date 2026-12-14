// Renewal candidates: policies ending within the 45-day window that are not renewed or cancelled.
import { carrierPolicyKey } from './carrier-keys';
import { RENEWAL_WINDOW_DAYS, URGENT_RENEWAL_DAYS, calendarDaysBetween } from './carrier-status';
import { formatCentavos, formatRenewalShortTag, isNonEmpty } from './attention-format';
import type {
  AttentionTaskItem,
  CandidateTask,
  PolicyIndex,
  QueuePolicyRow,
  QueueRenewalRow,
} from './attention-queue-types';
import { resolvePolicyTarget } from './attention-targets';

interface RenewalEligibilityInput {
  readonly policy: QueuePolicyRow | undefined;
  readonly renewal: QueueRenewalRow | undefined;
  readonly policyNumber: string | null;
  /** `carrierPolicyKey` of this policy ('' when it has no number). */
  readonly key: string;
}

function isPolicyCancelledForRenewal(
  info: RenewalEligibilityInput,
  cancelledKeys: ReadonlySet<string>,
): boolean {
  const { policy, renewal, key } = info;
  if (policy !== undefined && (policy.cancelled || policy.cancel_date !== null)) return true;
  if (renewal?.renewal_status === 'cancelada_no_renovable') return true;
  return key !== '' && cancelledKeys.has(key);
}

function isPolicyAlreadyRenewed(
  info: RenewalEligibilityInput,
  renewedKeys: ReadonlySet<string>,
): boolean {
  const { policy, renewal, key } = info;
  if (policy !== undefined && isNonEmpty(policy.renewal_policy_number)) return true;
  if (
    renewal !== undefined &&
    (renewal.renewal_status === 'renovada' || isNonEmpty(renewal.renewed_policy_number))
  ) {
    return true;
  }
  return key !== '' && renewedKeys.has(key);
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
  readonly cancelledKeys: ReadonlySet<string>;
  readonly today: string;
}): CandidateTask | null {
  const { policy, renewal, index, cancelledKeys, today } = input;
  const policyNumber = resolvePolicyNumber(policy, renewal);
  const key = carrierPolicyKey(policy?.insurer ?? renewal?.carrier, policyNumber);
  const eligibility = { policy, renewal, policyNumber, key };
  if (
    isPolicyCancelledForRenewal(eligibility, cancelledKeys) ||
    isPolicyAlreadyRenewed(eligibility, index.renewedKeys)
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

export function collectRenewalCandidates(input: {
  readonly policies: readonly QueuePolicyRow[];
  readonly latestRenewals: ReadonlyMap<string, QueueRenewalRow>;
  readonly index: PolicyIndex;
  readonly cancelledKeys: ReadonlySet<string>;
  readonly today: string;
}): CandidateTask[] {
  const { policies, latestRenewals, index, cancelledKeys, today } = input;
  const candidates: CandidateTask[] = [];
  const handledKeys = new Set<string>();

  for (const policy of policies) {
    const key = carrierPolicyKey(policy.insurer, policy.policy_number);
    const renewal = key !== '' ? latestRenewals.get(key) : undefined;
    if (key !== '') handledKeys.add(key);
    const candidate = buildRenewalCandidate({
      policy,
      renewal,
      index,
      cancelledKeys,
      today,
    });
    if (candidate !== null) candidates.push(candidate);
  }

  for (const [key, renewal] of latestRenewals) {
    if (handledKeys.has(key)) continue;
    const candidate = buildRenewalCandidate({
      policy: undefined,
      renewal,
      index,
      cancelledKeys,
      today,
    });
    if (candidate !== null) candidates.push(candidate);
  }
  return candidates;
}
