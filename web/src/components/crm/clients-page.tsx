import type { JSX } from 'react';
import type { ClientDetail, ClientPage } from '@/lib/crm/clients-data';
import { isFiltered, listKey, listPaths, type ListQuery, type Tab } from '@/lib/crm/list-query';
import { FilterBar, TypeTabs } from './clients-toolbar';
import { ClientsView } from './clients-view';
import { EngineCases } from './engine-cases';

// The clients page: engine cases, tabs by client type, filters and search, the table and the client
// panel. The agent's own /clientes and an admin's "ver como" (viewAs) render exactly this.
export function ClientsPageView(props: {
  /** Owner of the in-memory client cache: one per signed-in list. */
  scope: string;
  query: ListQuery;
  page: ClientPage;
  open: ClientDetail | null;
  tab: Tab;
  insurers: string[];
  viewAs?: string | undefined;
}): JSX.Element {
  const { path } = listPaths(props.viewAs);
  return (
    <div className="flex min-h-full flex-col">
      <header className="border-b border-neutral-200/80 px-5 py-5 space-y-6">
        <EngineCases viewAs={props.viewAs} />
        <div className="space-y-1">
          <h2 className="text-lg font-semibold">Contactos y relación comercial</h2>
          <p className="text-sm text-neutral-500">
            Los datos históricos se conservan separados. Abre un expediente para consultar sujetos,
            corregir datos y responder.
          </p>
        </div>
        <TypeTabs query={props.query} path={path} />
      </header>
      <FilterBar query={props.query} insurers={props.insurers} path={path} />
      <ClientsView
        // A new search or filter starts a fresh list.
        key={`${props.scope}|${listKey(props.query)}`}
        scope={props.scope}
        viewAs={props.viewAs}
        initialRows={props.page.rows}
        initialMore={props.page.more}
        initialOpen={props.open}
        initialTab={props.tab}
        emptyText={
          isFiltered(props.query)
            ? 'Ningún cliente coincide.'
            : 'No hay contactos históricos. Los expedientes del motor se consultan arriba.'
        }
      />
    </div>
  );
}
