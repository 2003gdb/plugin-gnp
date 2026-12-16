// Client-level classification and urgency ordering, built on the per-policy classification.
// Pure functions: zero I/O, browser-safe (no server/Excel dependencies), deterministic on `today`.
import {
  classifyPolicy,
  type PolicyClassification,
  type PolicyStatusInput,
  type PortfolioState,
} from './carrier-policy-status';
import {
  EMPTY_CARRIER_SNAPSHOT,
  snapshotFor,
  type CarrierPolicySnapshot,
} from './carrier-snapshot';

export * from './carrier-calendar';
export * from './carrier-policy-status';
export * from './carrier-snapshot';
export * from './receipt-grace';

export interface ClientClassification {
  readonly state: PortfolioState;
  readonly urgencyRank: number;
  readonly urgencyDays: number | null;
  readonly urgencyReason: string | null;
  readonly urgencyDetail?: string | null | undefined;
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
    const { receipts, renewal, cancellation } = snapshotFor(
      snapshot,
      policy.insurer,
      policy.policy_number,
    );
    return classifyPolicy({
      policy,
      receipts,
      renewal,
      cancellation,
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
    urgencyDetail: top.reasonDetail ?? null,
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
