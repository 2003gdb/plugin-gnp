import type { JSX } from 'react';
import { REASONS } from '@/lib/crm/attention-reasons';
import type { Attention } from '@/lib/crm/attention';
import type { ClientDetail, ClientPage } from '@/lib/crm/clients-data';
import { isFiltered, listKey, listPaths, type ListQuery, type Tab } from '@/lib/crm/list-query';
import { AttentionFilters } from './attention-filters';
import { FilterBar, TypeTabs } from './clients-toolbar';
import { ClientsView } from './clients-view';

function emptyText(query: ListQuery): string {
  if (query.attention !== null) return 'Nada por atender.';
  return isFiltered(query) ? 'Ningún cliente coincide.' : 'No hay contactos.';
}

// The clients page: tabs ("Por atender" and by client type), filters and search, the table and the
// client panel. The agent's own /clientes and an admin's "ver como" (viewAs) render exactly this.
export function ClientsPageView(props: {
  /** Owner of the in-memory client cache: one per signed-in list. */
  scope: string;
  query: ListQuery;
  /** The clients list; on "Por atender" its rows come from `attention` instead. */
  page: ClientPage;
  attention: Attention;
  open: ClientDetail | null;
  tab: Tab;
  insurers: string[];
  viewAs?: string | undefined;
}): JSX.Element {
  const { path } = listPaths(props.viewAs);
  const { query, attention } = props;
  const waiting = REASONS.reduce((sum, r) => sum + attention.counts[r], 0);
  return (
    <div className="flex min-h-full flex-col">
      <header className="border-b border-neutral-200/80 px-5 py-5 space-y-6">
        <div className="space-y-1">
          <h2 className="text-lg font-semibold">Contactos y relación comercial</h2>
          <p className="text-sm text-neutral-500">
            Los datos históricos se conservan separados. Abre un expediente para consultar sujetos,
            corregir datos y responder.
          </p>
        </div>
        <TypeTabs query={query} path={path} waiting={waiting} />
      </header>
      {query.attention === null ? (
        <FilterBar query={query} insurers={props.insurers} path={path} />
      ) : (
        <AttentionFilters active={query.attention} counts={attention.counts} path={path} />
      )}
      <ClientsView
        // A new search or filter starts a fresh list.
        key={`${props.scope}|${listKey(query)}`}
        scope={props.scope}
        viewAs={props.viewAs}
        initialRows={query.attention === null ? props.page.rows : attention.rows}
        initialMore={query.attention === null && props.page.more}
        attention={query.attention === null ? undefined : attention.info}
        initialOpen={props.open}
        initialTab={props.tab}
        emptyText={emptyText(query)}
      />
    </div>
  );
}
