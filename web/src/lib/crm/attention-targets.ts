// Links carrier observations to portfolio policies and contacts (by insurer key + policy number key).
import { carrierPolicyKey } from './carrier-keys';
import type {
  PolicyIndex,
  QueueContactRow,
  QueuePolicyPersonRow,
  QueuePolicyRow,
  QueueReceiptRow,
} from './attention-queue-types';
import { carrierLabel, formatPolicySummary, resolveContactPhone } from './attention-format';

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

export function buildPolicyIndex(
  policies: readonly QueuePolicyRow[],
  policyPeople: readonly QueuePolicyPersonRow[],
  contacts: readonly QueueContactRow[],
): PolicyIndex {
  const policyByKey = new Map<string, QueuePolicyRow>();
  const renewedKeys = new Set<string>();
  for (const p of policies) {
    const key = carrierPolicyKey(p.insurer, p.policy_number);
    if (key !== '' && !policyByKey.has(key)) policyByKey.set(key, p);
    const prevKey = carrierPolicyKey(p.insurer, p.previous_policy_number);
    if (prevKey !== '') renewedKeys.add(prevKey);
  }
  return {
    policyByKey,
    contactByPolicyId: indexContactsByPolicy(policyPeople, contacts),
    renewedKeys,
  };
}

export interface ResolvedTarget {
  readonly policyId: string | null;
  readonly contactId: string | null;
  readonly clientName: string;
  readonly phone: string | null;
  readonly waDigits: string | null;
  readonly policySummary: string;
  readonly insurer: string | null;
  readonly line: string | null;
}

export function resolvePolicyTarget(input: {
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
    insurer: insurer === '' ? null : insurer,
    line: resolvedLine,
  };
}

export function resolveReceiptTarget(obs: QueueReceiptRow, index: PolicyIndex): ResolvedTarget {
  return resolvePolicyTarget({
    policy: index.policyByKey.get(carrierPolicyKey(obs.carrier, obs.policy_number)),
    index,
    fallbackClientName: obs.client_name,
    fallbackCarrier: obs.carrier,
    line: obs.line,
    policyNumber: obs.policy_number,
  });
}
