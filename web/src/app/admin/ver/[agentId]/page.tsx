import { notFound } from 'next/navigation';
import type { JSX } from 'react';
import { ClientsView } from '@/components/crm/clients-view';
import { FilterBar, TypeTabs } from '@/components/crm/clients-toolbar';
import { currentAdmin, isUuid } from '@/lib/admin/admins';
import { viewedAgent, viewedClient, viewedClients, viewedInsurers } from '@/lib/admin/view-as';
import { isFiltered, listKey, listPaths, parseListQuery, parseTab } from '@/lib/crm/list-query';

// "Ver como" for an allowed admin: the agent's clients page as the agent sees it (same tabs, filters,
// search, table and panel). People, cars, policies and groups can be edited and every change is recorded
// with the admin as its author. Anyone else gets a plain 404, so the route is not revealed.
export default async function ViewAsPage({
  params,
  searchParams,
}: PageProps<'/admin/ver/[agentId]'>): Promise<JSX.Element> {
  const admin = await currentAdmin();
  if (admin === null) notFound();
  const { agentId } = await params;
  const agent = await viewedAgent(admin.id, agentId);
  if (agent === null) notFound();
  const search = await searchParams;
  const query = parseListQuery(search);
  const cliente = search['cliente'];
  const openId = typeof cliente === 'string' && isUuid(cliente) ? cliente : null;
  const [page, open, insurers] = await Promise.all([
    viewedClients(agentId, query, 0),
    openId === null ? Promise.resolve(null) : viewedClient(admin.id, agentId, openId),
    viewedInsurers(agentId),
  ]);
  const { path } = listPaths(agentId);
  return (
    <main className="flex min-h-dvh flex-col">
      <div className="border-b border-amber-300 bg-amber-50 px-5 py-2 text-sm text-amber-900">
        Vista de administrador · <strong>{agent.name}</strong> · ves lo mismo que esta cuenta; los
        cambios a personas, carros y pólizas quedan registrados a tu nombre ·{' '}
        <a href="/admin" className="underline">
          cambiar cuenta
        </a>
      </div>
      <header className="space-y-6 border-b border-neutral-200/80 px-5 py-5">
        <h2 className="text-lg font-semibold">Contactos y relación comercial</h2>
        <TypeTabs query={query} path={path} />
      </header>
      <FilterBar query={query} insurers={insurers} path={path} />
      <ClientsView
        // A new search or filter starts a fresh list.
        key={`${agentId}|${listKey(query)}`}
        scope={`admin:${admin.id}:${agentId}`}
        viewAs={agentId}
        initialRows={page.rows}
        initialMore={page.more}
        initialOpen={open}
        initialTab={parseTab(search['tab'])}
        emptyText={
          isFiltered(query) ? 'Ningún cliente coincide.' : 'Esta cuenta no tiene contactos.'
        }
      />
    </main>
  );
}
