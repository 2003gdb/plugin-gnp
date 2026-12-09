'use client';
import { useCallback, useEffect, useState } from 'react';
import type { JSX } from 'react';
import type { ClientDetail, ClientRow } from '@/lib/crm/clients-data';
import type { AttentionQueue } from '@/lib/crm/attention-queue';
import { classifyClient, mexicoToday } from '@/lib/crm/carrier-status';
import { rowPolicy, stageFromPolicies } from '@/lib/crm/portfolio-types';
import { listPaths, listHref, type ListQuery } from '@/lib/crm/list-query';
import { AttentionQueueView } from './attention-v2/attention-queue-view';
import { summaryRowFromTask } from './attention-v2/helpers';
import type { FilterCache } from './filter-cache';
import { createClientCache, createDetailLoader } from './client-cache';
import { ClientDrawer } from './client-drawer';
import type { Tab } from './client-drawer';
import { ClientsTable } from './clients-table';

interface Props {
  scope: string;
  initialRows: ClientRow[];
  initialMore: boolean;
  initialOpen: ClientDetail | null;
  initialId: string | null;
  query: ListQuery;
  cache: FilterCache;
  onListChange: () => void;
  initialTab: Tab;
  emptyText: string;
  /** The agent an admin is looking at ("ver como"); absent on the agent's own list. */
  viewAs?: string | undefined;
  /** Momento 2 3-milestone attention queue (urgent, next, done + upload freshness). */
  attentionQueue: AttentionQueue;
  /** Opens the Momento 1 upload modal from Momento 2 empty state (absent in read-only admin). */
  onOpenUpload?: (() => void) | undefined;
  /** Syncs the live urgent count back to the "Por atender" tab badge. */
  onUrgentCountChange?: ((count: number) => void) | undefined;
}
function urlWithClient(id: string | null): string {
  const url = new URL(window.location.href);
  if (id === null) {
    url.searchParams.delete('cliente');
    url.searchParams.delete('tab');
  } else url.searchParams.set('cliente', id);
  return url.pathname + url.search;
}
function useContactDetails(props: Props) {
  const [cache] = useState(() => {
    const instance = createClientCache(props.scope, fetch, listPaths(props.viewAs).api);
    if (props.initialOpen !== null) instance.seed(props.initialOpen);
    return instance;
  });
  const [detail, setDetail] = useState<ClientDetail | undefined>(props.initialOpen ?? undefined);
  const [error, setError] = useState<string>();
  const [revision, setRevision] = useState(0);
  const [loader] = useState(() => createDetailLoader(cache, { value: setDetail, error: setError }));
  const show = useCallback(
    (id: string | null): void => {
      void loader.select(id, true);
    },
    [loader],
  );
  function change(id: string, patch: Partial<ClientDetail>): void {
    cache.patch(id, patch);
    setDetail((current) => (current?.id === id ? { ...current, ...patch } : current));
  }
  function reload(id: string, onLoaded: (detail: ClientDetail) => void): void {
    void loader.select(id, true).then((loaded) => {
      if (!loaded) return;
      const current = cache.get(id);
      if (current === undefined) return;
      onLoaded(current);
      setRevision((value) => value + 1);
    });
  }
  function prefetch(id: string): void {
    void cache.load(id).catch(() => undefined);
  }
  const { initialId, initialOpen } = props;
  useEffect(() => {
    if (initialId !== null && initialOpen === null) show(initialId);
  }, [initialId, initialOpen, show]);
  return { detail, error, revision, show, change, reload, prefetch };
}
function usePanelNavigation(initial: string | null, show: (id: string | null) => void) {
  const [id, setId] = useState(initial);
  const [preferredTab, setPreferredTab] = useState<Tab | undefined>(undefined);
  const select = useCallback(
    (next: string | null): void => {
      setId(next);
      show(next);
    },
    [show],
  );
  useEffect(() => {
    function pop(): void {
      setPreferredTab(undefined);
      select(new URL(window.location.href).searchParams.get('cliente'));
    }
    window.addEventListener('popstate', pop);
    return () => {
      window.removeEventListener('popstate', pop);
    };
  }, [select]);
  function open(next: string, tab?: Tab): void {
    setPreferredTab(tab);
    if (next === id) return;
    window.history.pushState(null, '', urlWithClient(next));
    select(next);
  }
  function close(): void {
    setPreferredTab(undefined);
    window.history.pushState(null, '', urlWithClient(null));
    select(null);
  }
  return { id, preferredTab, open, close };
}
function useClientRows(props: Props) {
  const { cache, query } = props;
  const [rows, setRows] = useState(props.initialRows);
  const [more, setMore] = useState(props.initialMore);
  const [offset, setOffset] = useState(props.initialRows.length);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>();
  const [sentinel, setSentinel] = useState<HTMLDivElement | null>(null);
  useEffect(() => {
    const element = sentinel;
    if (element === null || !more || loading || error !== undefined) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();
        setLoading(true);
        cache
          .load(query, offset)
          .then((page) => {
            setRows((current) => {
              const seen = new Set(current.map((row) => row.id));
              return [...current, ...page.rows.filter((row) => !seen.has(row.id))];
            });
            setOffset(offset + page.rows.length);
            setMore(page.more);
          })
          .catch(() => {
            setError('No se pudieron cargar más contactos.');
          })
          .finally(() => {
            setLoading(false);
          });
      },
      { rootMargin: '400px' },
    );
    observer.observe(element);
    return () => {
      observer.disconnect();
    };
  }, [more, loading, error, offset, sentinel, cache, query]);
  function replace(detail: ClientDetail): void {
    props.onListChange();
    const updated = toRow(detail);
    setRows((current) => current.map((row) => (row.id === updated.id ? updated : row)));
  }
  return {
    rows,
    loading,
    replace,
    error,
    sentinel: setSentinel,
    retry: () => {
      setError(undefined);
    },
  };
}

export function ClientsView(props: Props): JSX.Element {
  const details = useContactDetails(props);
  const panel = usePanelNavigation(props.initialId, details.show);
  const { sentinel, ...list } = useClientRows(props);
  const { path, cases } = listPaths(props.viewAs);
  function change(patch: Partial<ClientDetail>): void {
    if (panel.id === null) return;
    details.change(panel.id, patch);
    if (details.detail?.id === panel.id) list.replace({ ...details.detail, ...patch });
  }
  return (
    <>
      {props.query.attention !== null ? (
        <AttentionQueueView
          queue={props.attentionQueue}
          query={props.query}
          api={listPaths(props.viewAs).api}
          readOnly={props.viewAs !== undefined}
          casePath={cases}
          onOpenClient={panel.open}
          onPrefetchClient={details.prefetch}
          onOpenUpload={props.onOpenUpload}
          onUrgentCountChange={props.onUrgentCountChange}
        />
      ) : list.rows.length === 0 ? (
        <p className="px-5 py-16 text-center text-[14px] text-neutral-400">{props.emptyText}</p>
      ) : (
        <div className="overflow-x-auto">
          <ClientsTable
            clients={list.rows}
            hrefFor={(id) => listHref(props.query, { path, cliente: id })}
            openId={panel.id}
            onOpen={panel.open}
            onPrefetch={details.prefetch}
          />
          <div ref={sentinel} aria-hidden className="h-px" />
          <PaginationStatus list={list} />
        </div>
      )}
      <SelectedClient props={props} details={details} panel={panel} list={list} onChange={change} />
    </>
  );
}
/** The panel tab a client opens on: explicit click choice, URL's for the first one, or Perfil. */
function openingTab(props: Props, id: string | null, preferred: Tab | undefined): Tab {
  if (preferred !== undefined) return preferred;
  if (props.initialId !== null && props.initialId === id) return props.initialTab;
  return 'datos';
}
function summaryFromQueue(queue: AttentionQueue, contactId: string): ClientRow | undefined {
  for (const bucket of [queue.urgent, queue.next, queue.done]) {
    const match = bucket.find((item) => item.contactId === contactId);
    if (match !== undefined) return summaryRowFromTask(match) ?? undefined;
  }
  return undefined;
}
function SelectedClient({
  props,
  details,
  panel,
  list,
  onChange,
}: {
  props: Props;
  details: ReturnType<typeof useContactDetails>;
  panel: ReturnType<typeof usePanelNavigation>;
  list: Omit<ReturnType<typeof useClientRows>, 'sentinel'>;
  onChange: (patch: Partial<ClientDetail>) => void;
}): JSX.Element | null {
  const summary =
    panel.id === null
      ? undefined
      : (list.rows.find((row) => row.id === panel.id) ??
        (details.detail?.id === panel.id ? toRow(details.detail) : undefined) ??
        summaryFromQueue(props.attentionQueue, panel.id));
  return (
    <>
      {panel.id === null || summary === undefined ? null : (
        <ClientDrawer
          key={panel.id}
          summary={summary}
          revision={details.revision}
          detail={details.detail?.id === panel.id ? details.detail : undefined}
          error={details.error}
          initialTab={openingTab(props, panel.id, panel.preferredTab)}
          hasBotEngine={props.attentionQueue.hasBotEngine}
          viewAs={props.viewAs}
          onClose={panel.close}
          onChange={onChange}
          onReload={() => {
            props.onListChange();
            if (panel.id !== null) details.reload(panel.id, list.replace);
          }}
        />
      )}
    </>
  );
}
function PaginationStatus({
  list,
}: {
  list: Omit<ReturnType<typeof useClientRows>, 'sentinel'>;
}): JSX.Element {
  return (
    <>
      {list.loading ? (
        <p role="status" className="py-4 text-center text-[13px] text-neutral-400">
          Cargando más…
        </p>
      ) : null}
      {list.error === undefined ? null : (
        <p role="alert" className="py-4 text-center text-[13px] text-red-600">
          {list.error}{' '}
          <button type="button" className="underline" onClick={list.retry}>
            Reintentar
          </button>
        </p>
      )}
    </>
  );
}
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

export function toRow(detail: ClientDetail): ClientRow {
  const quotes = detail.portfolio?.quotes ?? [];
  const openStatus = quotes
    .map(({ status }) => status)
    .find((status) => status === 'cotizando' || status === 'cotizada');
  const policies = ownPolicies(detail);
  const today = mexicoToday();
  const classification = classifyClient({ policies, today });
  return {
    id: detail.id,
    name: detail.name,
    insurers: detail.portfolio?.person.insurers ?? [],
    wa_id: detail.wa_id,
    phone: detailPhone(detail),
    client_type:
      detail.portfolio === null ? detail.client_type : stageFromPolicies(policies, today),
    quoteStatus: openStatus ?? null,
    policy: rowPolicy(policies, today),
    portfolioState: classification.state,
    urgencyDays: classification.urgencyDays,
    urgencyReason: classification.urgencyReason,
  };
}
