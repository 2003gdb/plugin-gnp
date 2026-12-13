// Pure matching between reactive queue entries and a client's policies in the drawer.
// Matches policy-linked items by policyId (or policyNumber fallback) — including group policies
// belonging to another member — while keeping unlinked items (e.g. bot cases) separate.
import type { PolicyView } from '@/lib/crm/portfolio-types';
import type { QueueEntry } from '../attention-v2/helpers';

export interface ClientFollowupPartition {
  readonly byPolicyId: ReadonlyMap<string, readonly QueueEntry[]>;
  readonly unlinked: readonly QueueEntry[];
}

export function cancelledPolicyPriority(
  policy: Pick<PolicyView, 'carrier_receipts'>,
  entries: readonly QueueEntry[],
): number {
  const priorities = { pendiente: 0, contactado: 1, atendido: 2 } as const;
  const receiptEntries = entries.filter((entry) => entry.item.externalFolio !== null);
  const trackedFolios = new Set(receiptEntries.map((entry) => entry.item.externalFolio));
  const untrackedPending = policy.carrier_receipts?.some(
    (receipt) =>
      receipt.reportKind === 'pending_receipts' && !trackedFolios.has(receipt.externalFolio),
  );
  if (untrackedPending === true) return 0;
  return receiptEntries.reduce((rank, entry) => Math.min(rank, priorities[entry.status]), 3);
}

export function partitionClientFollowups(
  entries: readonly QueueEntry[],
  clientId: string,
  policies: readonly Pick<PolicyView, 'id' | 'policy_number'>[],
): ClientFollowupPartition {
  const byPolicyId = new Map<string, QueueEntry[]>();
  const policyIdSet = new Set(policies.map((p) => p.id));
  const policyIdByNumber = new Map<string, string>();
  for (const p of policies) {
    if (
      p.policy_number !== null &&
      p.policy_number !== '' &&
      !policyIdByNumber.has(p.policy_number)
    ) {
      policyIdByNumber.set(p.policy_number, p.id);
    }
  }

  const unlinked: QueueEntry[] = [];
  for (const entry of entries) {
    const { item } = entry;
    let matchedPolicyId: string | null = null;
    if (item.policyId !== null && policyIdSet.has(item.policyId)) {
      matchedPolicyId = item.policyId;
    } else if (
      item.policyId === null &&
      item.policyNumber !== undefined &&
      item.policyNumber !== null &&
      item.policyNumber !== ''
    ) {
      matchedPolicyId = policyIdByNumber.get(item.policyNumber) ?? null;
    }

    if (matchedPolicyId !== null) {
      const list = byPolicyId.get(matchedPolicyId);
      if (list === undefined) byPolicyId.set(matchedPolicyId, [entry]);
      else list.push(entry);
    } else if (item.contactId === clientId) {
      unlinked.push(entry);
    }
  }

  return { byPolicyId, unlinked };
}
