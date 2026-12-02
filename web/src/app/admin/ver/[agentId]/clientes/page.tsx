import type { JSX } from 'react';
import { ClientsPageView } from '@/components/crm/clients-page';
import { isUuid } from '@/lib/admin/admins';
import { requireViewAs, viewedClient, viewedClients, viewedInsurers } from '@/lib/admin/view-as';
import { parseListQuery, parseTab } from '@/lib/crm/list-query';

// The agent's clients page in "ver como": same engine cases, tabs, filters, search, table and panel.
// People, cars, policies and groups can be edited; each change is recorded with the admin as author.
export default async function ViewAsClientsPage({
  params,
  searchParams,
}: PageProps<'/admin/ver/[agentId]/clientes'>): Promise<JSX.Element> {
  const { agentId } = await params;
  const adminId = await requireViewAs(agentId);
  const search = await searchParams;
  const query = parseListQuery(search);
  const cliente = search['cliente'];
  const openId = typeof cliente === 'string' && isUuid(cliente) ? cliente : null;
  const [page, open, insurers] = await Promise.all([
    viewedClients(agentId, query, 0),
    openId === null ? Promise.resolve(null) : viewedClient(adminId, agentId, openId),
    viewedInsurers(agentId),
  ]);
  return (
    <ClientsPageView
      scope={`admin:${adminId}:${agentId}`}
      viewAs={agentId}
      query={query}
      page={page}
      open={open}
      tab={parseTab(search['tab'])}
      insurers={insurers}
    />
  );
}
