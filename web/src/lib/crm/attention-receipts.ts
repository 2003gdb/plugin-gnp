// Receipt-driven attention candidates: bank rejections and agent collection.
import { carrierPolicyKey } from './carrier-keys';
import { isAgentCollection } from './carrier-status';
import { formatCentavos } from './attention-format';
import type { CandidateTask, PolicyIndex, QueueReceiptRow } from './attention-queue-types';
import { resolveReceiptTarget, type ResolvedTarget } from './attention-targets';
import {
  evaluateReceiptGrace,
  formatCollectionGraceTag,
  formatRejectionGraceTag,
} from './receipt-grace';

const AGENT_COLLECTION_URGENT_DAYS = 3;
const AGENT_COLLECTION_NEXT_DAYS = 15;

function graceFields(grace: ReturnType<typeof evaluateReceiptGrace>) {
  const graceState =
    grace.phase === 'in_grace' || grace.phase === 'grace_expired' ? grace.phase : null;
  return {
    graceState,
    graceDaysLeft: grace.daysLeftInGrace,
    graceEnd: grace.graceEnd,
    ...(grace.hasZeroGrace ? { hasZeroGrace: true } : {}),
  };
}

function buildRejectionCandidate(
  obs: QueueReceiptRow,
  target: ResolvedTarget,
  today: string,
): CandidateTask {
  const grace = evaluateReceiptGrace(obs, today);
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
      shortTag: formatRejectionGraceTag(grace),
      tone: 'red',
      amountSummary: formatCentavos(obs.amount_centavos, obs.currency),
      suggestedSnoozeDays: 2,
      contactedAt: null,
      resolvedAt: null,
      snoozeUntil: null,
      daysUntil: grace.daysUntilDue,
      ...graceFields(grace),
    },
  };
}

function buildCollectionCandidate(
  obs: QueueReceiptRow,
  target: ResolvedTarget,
  today: string,
): CandidateTask | null {
  const grace = evaluateReceiptGrace(obs, today);
  if (grace.daysUntilDue === null || grace.daysUntilDue > AGENT_COLLECTION_NEXT_DAYS) return null;
  const isUrgent = grace.daysUntilDue <= AGENT_COLLECTION_URGENT_DAYS;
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
      shortTag: formatCollectionGraceTag(grace),
      tone: isUrgent ? 'red' : 'amber',
      amountSummary: formatCentavos(obs.amount_centavos, obs.currency),
      suggestedSnoozeDays: isUrgent ? 2 : 7,
      contactedAt: null,
      resolvedAt: null,
      snoozeUntil: null,
      daysUntil: grace.daysUntilDue,
      ...graceFields(grace),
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
