import type { JSX } from 'react';
import type { Tab } from '@/components/crm/client-drawer';
import { ClientsView } from '@/components/crm/clients-view';
import { FilterBar, TypeTabs } from '@/components/crm/clients-toolbar';
import { listClients, loadClientDetail } from '@/lib/crm/clients-data';
import { parseListQuery } from '@/lib/crm/list-query';
import { createClient } from '@/lib/supabase/server';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// First page of clients and, for a shared link (?cliente=), that client's panel. After this render
// the list, the panel and edits all run in the browser (components/crm/clients-view.tsx).
export default async function ClientesPage({
  searchParams,
}: PageProps<'/clientes'>): Promise<JSX.Element> {
  const params = await searchParams;
  const query = parseListQuery(params);
  const cliente = params['cliente'];
  const openId = typeof cliente === 'string' && UUID.test(cliente) ? cliente : null;
  const tab: Tab = params['tab'] === 'conversacion' ? 'conversacion' : 'datos';

  const supabase = await createClient();
  const [page, open] = await Promise.all([
    listClients(query, 0, supabase),
    openId !== null ? loadClientDetail(openId, supabase) : Promise.resolve(null),
  ]);
  const filtered = query.type !== null || query.stage !== null || query.q !== '';

  return (
    <div className="flex min-h-full flex-col">
      <header className="border-b border-neutral-200/80 px-5 pt-3">
        <TypeTabs query={query} />
      </header>
      <FilterBar query={query} />
      <ClientsView
        // A new search or filter starts a fresh list.
        key={`${query.type ?? ''}|${query.stage ?? ''}|${query.q}`}
        initialRows={page.rows}
        initialMore={page.more}
        initialOpen={open}
        initialTab={tab}
        emptyText={
          filtered
            ? 'Ningún cliente coincide.'
            : 'Aún no tienes clientes. Aparecen aquí cuando alguien escribe a tu WhatsApp.'
        }
      />
    </div>
  );
}
