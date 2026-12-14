// Cancellation candidates: cancelled receipts, "cancelada no renovable" renewals and whole-policy
// cancellations (with cause) reported by the carrier. Matched by (insurer, policy number key).
import { carrierPolicyKey } from './carrier-keys';
import { causeLabel } from './cancellation-cause';
import type {
  CandidateTask,
  CancellationSummary,
  PolicyIndex,
  QueuePolicyCancellationRow,
  QueueReceiptRow,
  QueueRenewalRow,
} from './attention-queue-types';
import { formatCentavos } from './attention-format';
import { resolvePolicyTarget } from './attention-targets';
import { deduplicateLatestCancellations } from './carrier-status';

function upsertCancellation(
  map: Map<string, CancellationSummary>,
  key: string,
  entry: CancellationSummary,
): void {
  const prev = map.get(key);
  if (prev === undefined || entry.observedAt > prev.observedAt) {
    map.set(key, { ...entry, detail: entry.detail ?? prev?.detail ?? null });
  } else if (prev.detail === null && entry.detail !== null) {
    map.set(key, { ...prev, detail: entry.detail });
  }
}

function collectCancelledPolicies(input: {
  readonly latestReceipts: ReadonlyMap<string, QueueReceiptRow>;
  readonly latestRenewals: ReadonlyMap<string, QueueRenewalRow>;
  readonly policyCancellations: ReadonlyMap<string, QueuePolicyCancellationRow>;
  readonly policiesWithActivePending: ReadonlySet<string>;
}): Map<string, CancellationSummary> {
  const { latestReceipts, latestRenewals, policyCancellations, policiesWithActivePending } = input;
  const cancelByPolicy = new Map<string, CancellationSummary>();
  for (const obs of latestReceipts.values()) {
    const isCancelled = obs.report_kind === 'cancelled_receipts' && !obs.is_additional_contribution;
    const key = carrierPolicyKey(obs.carrier, obs.policy_number);
    if (!isCancelled || policiesWithActivePending.has(key)) continue;
    upsertCancellation(cancelByPolicy, key, {
      carrier: obs.carrier,
      line: obs.line,
      clientName: obs.client_name,
      amountCentavos: obs.amount_centavos,
      currency: obs.currency,
      observedAt: obs.observed_at,
      detail: null,
      policyNumber: obs.policy_number,
    });
  }
  for (const ren of latestRenewals.values()) {
    if (ren.renewal_status !== 'cancelada_no_renovable') continue;
    const key = carrierPolicyKey(ren.carrier, ren.policy_number);
    if (policiesWithActivePending.has(key)) continue;
    upsertCancellation(cancelByPolicy, key, {
      carrier: ren.carrier,
      line: ren.line,
      clientName: ren.client_name,
      amountCentavos: ren.previous_premium_centavos,
      currency: 'MXN',
      observedAt: ren.observed_at,
      detail: null,
      policyNumber: ren.policy_number,
    });
  }
  for (const pc of policyCancellations.values()) {
    const key = carrierPolicyKey(pc.carrier, pc.policy_number);
    if (policiesWithActivePending.has(key)) continue;
    upsertCancellation(cancelByPolicy, key, {
      carrier: pc.carrier,
      line: null,
      clientName: pc.client_name,
      amountCentavos: pc.premium_centavos === null ? null : Math.abs(pc.premium_centavos),
      currency: pc.currency,
      observedAt: pc.observed_at,
      detail: causeLabel(pc.cause_code, pc.cause_text),
      policyNumber: pc.policy_number,
    });
  }
  return cancelByPolicy;
}

export function collectCancellationCandidates(input: {
  readonly latestReceipts: ReadonlyMap<string, QueueReceiptRow>;
  readonly latestRenewals: ReadonlyMap<string, QueueRenewalRow>;
  readonly policyCancellations: readonly QueuePolicyCancellationRow[];
  readonly policiesWithActivePending: ReadonlySet<string>;
  readonly index: PolicyIndex;
}): { readonly candidates: CandidateTask[]; readonly cancelledKeys: Set<string> } {
  const cancelByPolicy = collectCancelledPolicies({
    latestReceipts: input.latestReceipts,
    latestRenewals: input.latestRenewals,
    policyCancellations: deduplicateLatestCancellations(input.policyCancellations),
    policiesWithActivePending: input.policiesWithActivePending,
  });
  const candidates: CandidateTask[] = [];
  const cancelledKeys = new Set<string>();
  for (const [key, info] of cancelByPolicy) {
    cancelledKeys.add(key);
    if (input.index.policyByKey.get(key)?.cancelled === true) continue;
    const target = resolvePolicyTarget({
      policy: input.index.policyByKey.get(key),
      index: input.index,
      fallbackClientName: info.clientName,
      fallbackCarrier: info.carrier,
      line: info.line,
      policyNumber: info.policyNumber,
    });
    candidates.push({
      latestObservedAt: info.observedAt,
      endOn: null,
      item: {
        itemKey: `cancelacion:${info.policyNumber}`,
        milestone: 'urgent',
        baseMilestone: 'urgent',
        followupStatus: 'pendiente',
        category: 'cancelacion',
        ...target,
        policyNumber: info.policyNumber,
        shortTag: 'Cancelado',
        tone: 'red',
        amountSummary: formatCentavos(info.amountCentavos, info.currency),
        detail: info.detail,
        suggestedSnoozeDays: 2,
        contactedAt: null,
        resolvedAt: null,
        snoozeUntil: null,
        daysUntil: null,
      },
    });
  }
  return { candidates, cancelledKeys };
}
