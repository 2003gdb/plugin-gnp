'use client';

import { useState, type JSX } from 'react';
import { REASONS } from '@/lib/crm/attention-reasons';
import type { Attention } from '@/lib/crm/attention';
import type { ClientDetail, ClientPage } from '@/lib/crm/clients-data';
import { isFiltered, listHref, listPaths, type ListQuery, type Tab } from '@/lib/crm/list-query';
import { AttentionFilters } from './attention-filters';
import { FilterBar, TypeTabs } from './clients-toolbar';
import { ClientsView } from './clients-view';
import { useFilterList } from './use-filter-list';
import { FilterNavigation } from './filter-navigation';

function emptyText(query: ListQuery): string {
  if (query.attention !== null) return 'Nada por atender.';
  return isFiltered(query) ? 'Ningún cliente coincide.' : 'No hay contactos.';
}

// The clients page: tabs ("Por atender" and by client type), filters and search, the table and the
// client panel. The agent's own /clientes and an admin's "ver como" (viewAs) render exactly this.
interface PageProps {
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
}

export function ClientsPageView(props: PageProps): JSX.Element {
  // A new server response (including router.refresh) owns a fresh snapshot and permissions.
  const [seed, setSeed] = useState({ page: props.page, version: 0 });
  if (seed.page !== props.page) setSeed({ page: props.page, version: seed.version + 1 });
  return (
    <FilterableClients
      key={JSON.stringify([
        props.scope,
        listHref(props.query),
        props.open?.id,
        props.tab,
        seed.version,
      ])}
      {...props}
    />
  );
}

function FilterableClients(props: PageProps): JSX.Element {
  const { path, api } = listPaths(props.viewAs);
  const initial =
    props.query.attention === null
      ? props.page
      : {
          rows: props.attention.rows,
          more: false,
          attention: props.attention,
        };
  const filters = useFilterList({
    initial: {
      query: props.query,
      id: props.open?.id ?? null,
      tab: props.tab,
      page: initial,
      fromServer: true,
    },
    counts: props.attention.counts,
    insurers: props.insurers,
    api,
  });
  const { query, page, id, tab, error } = filters.selection;
  const waiting = REASONS.reduce((sum, r) => sum + filters.counts[r], 0);
  return (
    <FilterNavigation.Provider value={filters}>
      <div className="flex min-h-full flex-col">
        <header className="space-y-2 border-b border-neutral-200/80 px-5 pt-5">
          <h2 className="text-lg font-semibold">Clientes</h2>
          <TypeTabs query={query} path={path} waiting={waiting} />
        </header>
        {query.attention === null ? (
          <FilterBar query={query} insurers={filters.insurers} path={path} />
        ) : (
          <AttentionFilters active={query.attention} counts={filters.counts} path={path} />
        )}
        {page !== undefined ? (
          <ClientsView
            key={listHref(query)}
            scope={props.scope}
            viewAs={props.viewAs}
            initialRows={page.rows}
            initialMore={page.more}
            attention={page.attention?.info}
            initialId={id}
            initialOpen={filters.selection.fromServer === true ? props.open : null}
            initialTab={tab}
            cache={filters.cache}
            onListChange={filters.invalidate}
            query={query}
            emptyText={emptyText(query)}
          />
        ) : (
          <ListStatus error={error === true} retry={filters.retry} />
        )}
      </div>
    </FilterNavigation.Provider>
  );
}

function ListStatus({ error, retry }: { error: boolean; retry: () => void }): JSX.Element {
  return error ? (
    <p role="alert" className="px-5 py-8 text-sm text-red-600">
      No se pudieron cargar los contactos.{' '}
      <button type="button" className="underline" onClick={retry}>
        Reintentar
      </button>
    </p>
  ) : (
    <p role="status" className="px-5 py-8 text-sm text-neutral-500">
      Cargando contactos…
    </p>
  );
}
