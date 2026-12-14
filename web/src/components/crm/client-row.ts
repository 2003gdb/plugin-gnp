// One client's row in the clients table, rebuilt from their loaded details after an edit.
import type { ClientDetail, ClientRow } from '@/lib/crm/client-types';
import { classifyClient, mexicoToday } from '@/lib/crm/carrier-status';
import { rowPolicy, stageFromPolicies } from '@/lib/crm/portfolio-types';
import { clientAge } from '@/lib/crm/client-age';
import { contractedPolicies } from '@/lib/crm/policy-lines';

function detailPhone(detail: ClientDetail): string | null {
  return detail.portfolio !== null ? detail.portfolio.person.phone : (detail.phone ?? null);
}

/** Age, income and dependents, from the loaded card. */
function profileColumns(
  detail: ClientDetail,
  today: string,
): Pick<ClientRow, 'age' | 'income_range' | 'dependents'> {
  const portfolio = detail.portfolio;
  if (portfolio === null) return { age: null, income_range: null };
  return {
    age: clientAge(portfolio.person, today),
    income_range: portfolio.person.income_range,
    dependents: portfolio.group.members.filter((m) => m.economic_dependent === true).length,
  };
}

export function toRow(detail: ClientDetail): ClientRow {
  const policies = contractedPolicies(detail.portfolio, detail.id);
  const today = mexicoToday();
  const classification = classifyClient({ policies, today });
  return {
    id: detail.id,
    name: detail.name,
    insurers: detail.portfolio?.person.insurers ?? [],
    lines: detail.lines,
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
