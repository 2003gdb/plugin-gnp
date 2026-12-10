// One client's row in the clients table, rebuilt from their loaded details after an edit.
import type { ClientDetail, ClientRow } from '@/lib/crm/clients-data';
import { classifyClient, mexicoToday } from '@/lib/crm/carrier-status';
import { rowPolicy, stageFromPolicies } from '@/lib/crm/portfolio-types';
import { clientAge } from '@/lib/crm/client-age';

function detailPhone(detail: ClientDetail): string | null {
  return detail.portfolio !== null ? detail.portfolio.person.phone : (detail.phone ?? null);
}

function ownPolicies(detail: ClientDetail) {
  return (
    detail.portfolio?.policies.filter((policy) =>
      policy.people.some(
        ({ contact_id, role }) => contact_id === detail.id && role === 'contratante',
      ),
    ) ?? []
  );
}

/** Ramos, age, income and dependents, from the loaded card. */
function profileColumns(
  detail: ClientDetail,
  today: string,
): Pick<ClientRow, 'lines' | 'age' | 'income_range' | 'dependents'> {
  const portfolio = detail.portfolio;
  if (portfolio === null) return { lines: detail.lines, age: null, income_range: null };
  return {
    lines: portfolio.person.lines,
    age: clientAge(portfolio.person, today),
    income_range: portfolio.person.income_range,
    dependents: portfolio.group.members.filter((m) => m.economic_dependent === true).length,
  };
}

export function toRow(detail: ClientDetail): ClientRow {
  const policies = ownPolicies(detail);
  const today = mexicoToday();
  const classification = classifyClient({ policies, today });
  return {
    id: detail.id,
    name: detail.name,
    insurers: detail.portfolio?.person.insurers ?? [],
    ...profileColumns(detail, today),
    wa_id: detail.wa_id,
    phone: detailPhone(detail),
    client_type:
      detail.portfolio === null ? detail.client_type : stageFromPolicies(policies, today),
    policy: rowPolicy(policies, today),
    portfolioState: classification.state,
    urgencyDays: classification.urgencyDays,
    urgencyReason: classification.urgencyReason,
  };
}
