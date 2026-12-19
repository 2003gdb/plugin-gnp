// Pure rules for the Pólizas tab: a policy's ramo label, its state when the carrier gave none,
// whose name it is under, and how the tab groups policies (own, family, cancelled).
import type { PolicyStatusInput } from '@/lib/crm/carrier-policy-status';
import { classifyPolicy } from '@/lib/crm/carrier-status';
import { INSURED_LINES } from '@/lib/crm/policy-lines';
import { orText, type PolicyView } from '@/lib/crm/portfolio-types';
import { LINES } from '@/types';
import type { QueueEntry } from '../attention-v2/helpers';
import type { PolicyStateInput } from '../policy-state-pill';
import { cancelledPolicyPriority } from './policy-followups';

/** What grouping reads of a policy; the full PolicyView has it. */
export type GroupablePolicy = PolicyStatusInput &
  Pick<PolicyView, 'id' | 'people' | 'carrier_state' | 'carrier_receipts'>;

export const lineLabel = (line: string | null, hasVehicle: boolean): string => {
  if (line === null) return hasVehicle ? 'Autos' : 'Póliza';
  return LINES.find((l) => l.value === line)?.label ?? line;
};

/** The person the agent picked as covered by the policy, if any. */
export const insuredOf = (
  policy: Pick<PolicyView, 'people'>,
): PolicyView['people'][number] | undefined => policy.people.find((x) => x.role === 'asegurado');

/**
 * The card's heading: the car ("VW Jetta") for Autos, the covered person for Vida and Gastos médicos
 * when it is someone other than this client, and the ramo otherwise.
 */
export function policyHeading(
  policy: Pick<PolicyView, 'line' | 'vehicle_id' | 'people'>,
  personId: string,
  carModel: string | null | undefined,
): string {
  const ramo = lineLabel(policy.line, policy.vehicle_id !== null);
  if (policy.vehicle_id !== null || policy.line === 'autos') return carModel ?? ramo;
  if (policy.line === null || !INSURED_LINES.has(policy.line)) return ramo;
  const insured = insuredOf(policy);
  return insured === undefined || insured.contact_id === personId
    ? ramo
    : orText(insured.name, ramo);
}

export function resolvePolicyStateInput(
  policy: PolicyStatusInput & Pick<PolicyView, 'carrier_state'>,
  today: string,
): PolicyStateInput {
  if (policy.carrier_state !== undefined) return policy.carrier_state;
  const c = classifyPolicy({ policy, receipts: [], renewal: undefined, today });
  return {
    state: c.state,
    urgencyDays: c.daysUntil,
    urgencyReason: c.reason,
    reasonDetail: c.reasonDetail ?? null,
  };
}

export function contratanteOfOtherPerson(
  policy: Pick<PolicyView, 'people'>,
  personId: string,
): { readonly name: string; readonly gender: string | null } | null {
  const contratante = policy.people.find((x) => x.role === 'contratante');
  if (contratante === undefined || contratante.contact_id === personId) return null;
  return {
    name: orText(contratante.name, 'sin nombre'),
    gender: contratante.gender ?? null,
  };
}

export interface PolicyGroups<P extends GroupablePolicy> {
  readonly own: P[];
  readonly family: P[];
  readonly cancelled: P[];
}

/**
 * Cancelled policies go to their own group, ordered by follow-up priority; of the rest, those under
 * another person's name are the family's, and the others are the client's own.
 */
export function groupPolicies<P extends GroupablePolicy>({
  policies,
  personId,
  today,
  followupsByPolicy,
}: {
  readonly policies: readonly P[];
  readonly personId: string;
  readonly today: string;
  readonly followupsByPolicy: ReadonlyMap<string, readonly QueueEntry[]>;
}): PolicyGroups<P> {
  const groups: PolicyGroups<P> = { own: [], family: [], cancelled: [] };
  for (const policy of policies) {
    if (resolvePolicyStateInput(policy, today).state === 'cancelada') {
      groups.cancelled.push(policy);
    } else if (contratanteOfOtherPerson(policy, personId) !== null) {
      groups.family.push(policy);
    } else {
      groups.own.push(policy);
    }
  }
  groups.cancelled.sort(
    (a, b) =>
      cancelledPolicyPriority(a, followupsByPolicy.get(a.id) ?? []) -
      cancelledPolicyPriority(b, followupsByPolicy.get(b.id) ?? []),
  );
  return groups;
}
