import { LINES } from '@/types';
import type { PolicyView, Portfolio } from './portfolio-types';

type PolicyLine = Pick<PolicyView, 'line' | 'vehicle_id'>;

function policyLine(policy: PolicyLine): string | null {
  return policy.line ?? (policy.vehicle_id == null ? null : 'autos');
}

export function contractedLines(policies: readonly PolicyLine[]): string[] {
  const lines = new Set(policies.map(policyLine));
  return LINES.filter(({ value }) => lines.has(value)).map(({ value }) => value);
}

export function contractedPolicies(portfolio: Portfolio | null, contactId: string): PolicyView[] {
  return (
    portfolio?.policies.filter((policy) =>
      policy.people.some(
        (person) => person.contact_id === contactId && person.role === 'contratante',
      ),
    ) ?? []
  );
}

/** Ramos whose card names the covered person, picked by the agent. */
export const INSURED_LINES: ReadonlySet<string> = new Set(['vida', 'gastos_medicos']);
