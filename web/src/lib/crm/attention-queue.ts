// Pure Momento 2 attention queue builder: computes Hito 1 (urgent), Hito 2 (next), and Hito 3 (done)
// from append-only carrier observations, portfolio policies, agent follow-ups, and optional bot cases.
// Zero I/O, deterministic on `today`, never includes silent on-track domiciled receipts.
// Observations match policies by (insurer key, policy number key); see `carrier-keys.ts`.
import { collectCancellationCandidates } from './attention-cancellations';
import { computeFreshness } from './attention-freshness';
import type { AttentionQueue, BuildAttentionQueueInput } from './attention-queue-types';
import { collectReceiptCandidates } from './attention-receipts';
import { collectRenewalCandidates } from './attention-renewals';
import { buildBotCandidate, routeCandidatesToMilestones } from './attention-routing';
import { buildPolicyIndex } from './attention-targets';
import {
  deduplicateLatestReceipts,
  deduplicateLatestRenewals,
  mexicoToday,
} from './carrier-status';

export type * from './attention-queue-types';

/**
 * Pure Momento 2 attention queue builder.
 * Computes Hito 1 (`urgent`), Hito 2 (`next`), and Hito 3 (`done`) with strict carrier truth rules.
 */
export function buildAttentionQueue(input: BuildAttentionQueueInput): AttentionQueue {
  const today = input.today ?? mexicoToday();
  const freshness = computeFreshness(input.uploads, today);
  const latestReceipts = deduplicateLatestReceipts(input.receipts);
  const index = buildPolicyIndex(input.policies, input.policyPeople, input.contacts);
  const latestRenewals = deduplicateLatestRenewals(input.renewals);
  for (const [key, renewal] of latestRenewals) {
    const end = index.policyByKey.get(key)?.end_on;
    if (end != null && renewal.end_on < end) latestRenewals.delete(key);
  }

  const { candidates: receiptCandidates, policiesWithActivePending } = collectReceiptCandidates(
    latestReceipts,
    index,
    today,
  );
  const { candidates: cancelCandidates, cancelledKeys } = collectCancellationCandidates({
    latestReceipts,
    latestRenewals,
    policyCancellations: input.policyCancellations ?? [],
    policiesWithActivePending,
    index,
  });
  const renewalCandidates = collectRenewalCandidates({
    policies: input.policies,
    latestRenewals,
    index,
    cancelledKeys,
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
