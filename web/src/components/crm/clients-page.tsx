'use client';

import { useCallback, useState, type Dispatch, type JSX, type SetStateAction } from 'react';
import type { Attention } from '@/lib/crm/attention';
import type { AttentionQueue } from '@/lib/crm/attention-queue';
import type { ClientDetail, ClientPage } from '@/lib/crm/clients-data';
import { isFiltered, listHref, listPaths, type ListQuery, type Tab } from '@/lib/crm/list-query';
import {
  applyFollowupStatus,
  computeUrgentProgress,
  toQueueEntries,
  type FollowupStatusPatch,
  type QueueEntry,
} from './attention-v2/helpers';
import { FilterBar, TypeTabs } from './clients-toolbar';
import { ClientsView } from './clients-view';
import { useFilterList } from './use-filter-list';
import { FilterNavigation } from './filter-navigation';
import { CaseReadIssue } from './case-read-issue';
import { UploadFreshnessButton } from './carrier-import/freshness-button';
import { CarrierUploadModal } from './carrier-import/upload-modal';
import { NewClientButton } from './new-client/new-client-button';
import type { PortalIssue } from '@/lib/engine-portal/result';

function emptyText(query: ListQuery, issue?: PortalIssue): string {
  if (query.attention !== null)
    return issue === undefined
      ? 'Nada por atender.'
      : 'No se pudieron consultar las conversaciones.';
  if (query.view === 'polizas')
    return isFiltered(query) ? 'Ninguna póliza coincide.' : 'No hay pólizas.';
  return isFiltered(query) ? 'Ningún cliente coincide.' : 'No hay contactos.';
}

// The clients page: tabs ("Por atender" and by client type), filters and search, the table and the
// client panel. The agent's own /clientes and an admin's "ver como" (viewAs) render exactly this.
interface PageProps {
  /** Owner of the in-memory client cache: one per signed-in list. */
  scope: string;
  query: ListQuery;
  /** The clients list; on "Por atender" its rows come from `attentionQueue` instead. */
  page: ClientPage;
  attention: Attention;
  attentionQueue: AttentionQueue;
  open: ClientDetail | null;
  tab: Tab;
  insurers: string[];
  viewAs?: string | undefined;
}

export function ClientsPageView(props: PageProps): JSX.Element {
  // A new server response (including router.refresh) owns a fresh snapshot and permissions.
  const [seed, setSeed] = useState({
    page: props.page,
    queue: props.attentionQueue,
    version: 0,
  });
  if (seed.page !== props.page || seed.queue !== props.attentionQueue) {
    setSeed({ page: props.page, queue: props.attentionQueue, version: seed.version + 1 });
  }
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

function ClientsHeader(props: {
  readonly query: ListQuery;
  readonly path: string;
  readonly viewAs: string | undefined;
  readonly urgentCount: number;
  readonly freshness: AttentionQueue['freshness'];
  readonly onOpenUpload: () => void;
}): JSX.Element {
  return (
    <header className="space-y-2 border-b border-neutral-200/80 px-5 pt-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">Clientes</h2>
        <div className="flex items-center gap-2">
          {props.viewAs === undefined ? (
            <UploadFreshnessButton freshness={props.freshness} onOpen={props.onOpenUpload} />
          ) : null}
          <NewClientButton
            viewAs={props.viewAs}
            cardHref={(id) => listHref(props.query, { cliente: id, path: props.path })}
          />
        </div>
      </div>
      <TypeTabs query={props.query} path={props.path} waiting={props.urgentCount} />
    </header>
  );
}

function initialFilterPage(props: PageProps) {
  return props.query.attention === null
    ? props.page
    : { rows: props.attention.rows, more: false, attention: props.attention };
}

/** The clients list never asks for the second factor; only the bot's own screens do (owner, 2026-12-10). */
export function listIssue(issue: PortalIssue | undefined): PortalIssue | undefined {
  return issue === 'mfa' ? undefined : issue;
}

function AttentionBanner({
  issue,
}: {
  readonly issue: PortalIssue | undefined;
}): JSX.Element | null {
  if (issue === undefined) return null;
  return (
    <div role="alert" className="space-y-2 bg-amber-50 px-5 py-3">
      <CaseReadIssue issue={issue} />
    </div>
  );
}

function FilterableClients(props: PageProps): JSX.Element {
  const { path, api } = listPaths(props.viewAs);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [queueEntries, setQueueEntries] = useState<QueueEntry[]>(() =>
    toQueueEntries(props.attentionQueue),
  );
  const urgentCount = computeUrgentProgress(queueEntries).urgentPending;
  const handleFollowupChange = useCallback((patch: FollowupStatusPatch): void => {
    setQueueEntries((prev) => applyFollowupStatus(prev, patch));
  }, []);
  const filters = useFilterList({
    initial: {
      query: props.query,
      id: props.open?.id ?? null,
      tab: props.tab,
      page: initialFilterPage(props),
      fromServer: true,
    },
    counts: props.attention.counts,
    insurers: props.insurers,
    api,
  });
  const { query, page } = filters.selection;
  const attentionIssue = listIssue(page?.attention?.issue ?? props.attention.issue);
  const openUpload =
    props.viewAs === undefined
      ? (): void => {
          setUploadOpen(true);
        }
      : undefined;
  return (
    <FilterNavigation.Provider value={filters}>
      <div className="flex min-h-full flex-col">
        <ClientsHeader
          query={query}
          path={path}
          viewAs={props.viewAs}
          urgentCount={urgentCount}
          freshness={props.attentionQueue.freshness}
          onOpenUpload={() => {
            setUploadOpen(true);
          }}
        />
        <AttentionBanner issue={attentionIssue} />
        <FilterBar query={query} insurers={filters.insurers} path={path} />
        <ClientListContent
          props={props}
          filters={filters}
          issue={attentionIssue}
          queueEntries={queueEntries}
          setQueueEntries={setQueueEntries}
          onFollowupChange={handleFollowupChange}
          onOpenUpload={openUpload}
        />
        {uploadOpen && openUpload !== undefined ? (
          <CarrierUploadModal
            onClose={() => {
              setUploadOpen(false);
            }}
            onDataChanged={filters.invalidate}
          />
        ) : null}
      </div>
    </FilterNavigation.Provider>
  );
}

function ClientListContent({
  props,
  filters,
  issue,
  queueEntries,
  setQueueEntries,
  onFollowupChange,
  onOpenUpload,
}: {
  props: PageProps;
  filters: ReturnType<typeof useFilterList>;
  issue: PortalIssue | undefined;
  queueEntries: readonly QueueEntry[];
  setQueueEntries: Dispatch<SetStateAction<QueueEntry[]>>;
  onFollowupChange: (patch: FollowupStatusPatch) => void;
  onOpenUpload: (() => void) | undefined;
}): JSX.Element {
  const { query, page, id, tab, error } = filters.selection;
  if (query.attention === null && page === undefined) {
    return <ListStatus error={error === true} retry={filters.retry} />;
  }
  return (
    <ClientsView
      key={listHref(query)}
      scope={props.scope}
      viewAs={props.viewAs}
      initialRows={page?.rows ?? []}
      initialMore={page?.more ?? false}
      policies={page?.policies}
      attentionQueue={props.attentionQueue}
      queueEntries={queueEntries}
      setQueueEntries={setQueueEntries}
      onFollowupChange={onFollowupChange}
      onOpenUpload={onOpenUpload}
      initialId={id}
      initialOpen={filters.selection.fromServer === true ? props.open : null}
      initialTab={tab}
      cache={filters.cache}
      onListChange={filters.invalidate}
      query={query}
      emptyText={emptyText(query, issue)}
    />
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
