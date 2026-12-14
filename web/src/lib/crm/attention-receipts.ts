// Receipt-driven attention candidates: bank rejections and agent collection.
import { carrierPolicyKey } from './carrier-keys';
import { calendarDaysBetween, isAgentCollection } from './carrier-status';
import { formatCentavos, formatCollectionShortTag } from './attention-format';
import type { CandidateTask, PolicyIndex, QueueReceiptRow } from './attention-queue-types';
import { resolveReceiptTarget, type ResolvedTarget } from './attention-targets';

const AGENT_COLLECTION_URGENT_DAYS = 3;
const AGENT_COLLECTION_NEXT_DAYS = 15;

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
  if (isAgentCollection(obs)) {
    return buildCollectionCandidate(obs, resolveReceiptTarget(obs, index), today);
  }
  return null;
}

export function collectReceiptCandidates(
  latestReceipts: ReadonlyMap<string, QueueReceiptRow>,
  index: PolicyIndex,
  today: string,
): { readonly candidates: CandidateTask[]; readonly policiesWithActivePending: Set<string> } {
  const policiesWithActivePending = new Set<string>();
  const candidates: CandidateTask[] = [];
  for (const obs of latestReceipts.values()) {
    if (obs.report_kind === 'pending_receipts' && !obs.is_additional_contribution) {
      policiesWithActivePending.add(carrierPolicyKey(obs.carrier, obs.policy_number));
    }
    const candidate = buildReceiptCandidate(obs, index, today);
    if (candidate !== null) candidates.push(candidate);
  }
  return { candidates, policiesWithActivePending };
}
