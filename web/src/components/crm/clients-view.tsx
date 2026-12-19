'use client';
import type { WhatsAppTemplate } from '@/lib/whatsapp/message-template';
import { useRouter } from 'next/navigation';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from 'react';
import type { JSX } from 'react';
import type { ClientDetail, ClientRow } from '@/lib/crm/client-types';
import type { AttentionQueue } from '@/lib/crm/attention-queue';
import { listPaths, listHref, panelTab, parseTab, type ListQuery } from '@/lib/crm/list-query';
import { AttentionQueueView } from './attention-v2/attention-queue-view';
import {
  summaryRowFromTask,
  type FollowupStatusPatch,
  type QueueEntry,
} from './attention-v2/helpers';
import type { FilterCache } from './filter-cache';
import { createClientCache, createDetailLoader } from './client-cache';
import { ClientDrawer } from './client-drawer';
import type { Tab } from './client-drawer';
import { ClientsTable } from './clients-table';
import { toRow } from './client-row';

export { toRow } from './client-row';
import { PoliciesTable, policySummary } from './policies-table';
import type { PolicyListRow } from '@/lib/crm/policies-list';

interface Props {
  scope: string;
  whatsappTemplates?: readonly WhatsAppTemplate[] | undefined;
  initialRows: ClientRow[];
  initialMore: boolean;
  /** The Pólizas tab's rows (query.view === 'polizas'). */
  policies?: readonly PolicyListRow[] | undefined;
  initialOpen: ClientDetail | null;
  initialId: string | null;
  query: ListQuery;
  cache: FilterCache;
  onListChange: () => void;
  initialTab: Tab;
  emptyText: string;
  /** A newer list is loading: this one stays in place, dimmed and not clickable, until it arrives. */
  stale?: boolean | undefined;
  /** The agent an admin is looking at ("ver como"); absent on the agent's own list. */
  viewAs?: string | undefined;
  /** Momento 2 4-milestone attention queue (urgent, next, contacted, done + upload freshness). */
  attentionQueue: AttentionQueue;
  /** Shared reactive queue entries synchronized across Por atender and the client drawer. */
  queueEntries?: readonly QueueEntry[] | undefined;
  setQueueEntries?: Dispatch<SetStateAction<QueueEntry[]>> | undefined;
  onFollowupChange?: ((patch: FollowupStatusPatch) => void) | undefined;
  /** Opens the Momento 1 upload modal from Momento 2 empty state (absent in read-only admin). */
  onOpenUpload?: (() => void) | undefined;
  /** Syncs the live urgent count back to the "Por atender" tab badge. */
  onUrgentCountChange?: ((count: number) => void) | undefined;
}
function urlWithClient(id: string | null, tab?: Tab): string {
  const url = new URL(window.location.href);
  if (id === null) {
    url.searchParams.delete('cliente');
    url.searchParams.delete('tab');
  } else {
    url.searchParams.set('cliente', id);
    if (tab === undefined || tab === 'datos') url.searchParams.delete('tab');
    else url.searchParams.set('tab', tab);
  }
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
      void loader.select(id, 'refresh');
    },
    [loader],
  );
  function change(id: string, patch: Partial<ClientDetail>): void {
    cache.patch(id, patch);
    setDetail((current) => (current?.id === id ? { ...current, ...patch } : current));
  }
  function reload(id: string, onLoaded: (detail: ClientDetail) => void): void {
    void loader.select(id, 'after-save').then((loaded) => {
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
  const [policyTarget, setPolicyTarget] = useState<{
    id: string | null;
    number: string | null;
    cancellation: boolean;
  }>();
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
      const params = new URL(window.location.href).searchParams;
      const rawTab = params.get('tab');
      setPreferredTab(rawTab === null ? undefined : parseTab(rawTab));
      select(params.get('cliente'));
    }
    window.addEventListener('popstate', pop);
    return () => {
      window.removeEventListener('popstate', pop);
    };
  }, [select]);
  function open(
    next: string,
    tab?: Tab,
    policy?: { id: string | null; number: string | null; cancellation: boolean },
  ): void {
    setPolicyTarget(policy);
    setPreferredTab(tab);
    if (next === id) return;
    window.history.pushState(null, '', urlWithClient(next, tab));
    select(next);
  }
  function close(): void {
    setPreferredTab(undefined);
    setPolicyTarget(undefined);
    window.history.pushState(null, '', urlWithClient(null));
    select(null);
  }
  return { id, preferredTab, policyTarget, open, close };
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
  const router = useRouter();
  const hiddenCancellations = useRef<QueueEntry[]>([]);
  const details = useContactDetails(props);
  const panel = usePanelNavigation(props.initialId, details.show);
  const { sentinel, ...list } = useClientRows(props);
  const { path, cases } = listPaths(props.viewAs);
  const defaultTab = panelTab(props.query, undefined);
  function change(patch: Partial<ClientDetail>): void {
    if (panel.id === null) return;
    const previous = details.detail?.portfolio?.policies ?? [];
    const next = patch.portfolio?.policies ?? [];
    for (const policy of next) {
      const old = previous.find((item) => item.id === policy.id);
      if (old === undefined || old.cancelled === policy.cancelled) continue;
      const matches = (entry: QueueEntry): boolean =>
        entry.item.category === 'cancelacion' &&
        (entry.item.policyId === policy.id ||
          (entry.item.policyId === null &&
            policy.policy_number !== null &&
            entry.item.policyNumber === policy.policy_number));
      if (policy.cancelled) {
        const removed = (props.queueEntries ?? []).filter(matches);
        hiddenCancellations.current = [
          ...hiddenCancellations.current.filter((entry) => !matches(entry)),
          ...removed,
        ];
        props.setQueueEntries?.((entries) => entries.filter((entry) => !matches(entry)));
      } else {
        const restored = hiddenCancellations.current.filter(matches);
        if (restored.length === 0) router.refresh();
        hiddenCancellations.current = hiddenCancellations.current.filter(
          (entry) => !matches(entry),
        );
        props.setQueueEntries?.((entries) => [
          ...entries,
          ...restored.filter(
            (item) => !entries.some((entry) => entry.item.itemKey === item.item.itemKey),
          ),
        ]);
      }
    }
    details.change(panel.id, patch);
    if (details.detail?.id === panel.id) list.replace({ ...details.detail, ...patch });
  }
  // The delay keeps quick loads from flashing.
  const listClass =
    props.stale === true
      ? 'overflow-x-auto pointer-events-none opacity-50 transition-opacity delay-150 duration-200'
      : 'overflow-x-auto';
  return (
    <>
      {props.query.attention !== null ? (
        <AttentionQueueView
          queue={props.attentionQueue}
          whatsappTemplates={props.whatsappTemplates}
          entries={props.queueEntries}
          setEntries={props.setQueueEntries}
          query={props.query}
          api={listPaths(props.viewAs).api}
          readOnly={props.viewAs !== undefined}
          casePath={cases}
          onOpenClient={panel.open}
          onPrefetchClient={details.prefetch}
          onOpenUpload={props.onOpenUpload}
          onUrgentCountChange={props.onUrgentCountChange}
        />
      ) : props.query.view === 'polizas' ? (
        (props.policies ?? []).length === 0 ? (
          <p className="px-5 py-16 text-center text-[14px] text-neutral-400">{props.emptyText}</p>
        ) : (
          <div className={listClass} aria-busy={props.stale}>
            <PoliciesTable
              policies={props.policies ?? []}
              hrefFor={(id) => listHref(props.query, { path, cliente: id, tab: defaultTab })}
              openId={panel.id}
              onOpen={(id) => {
                panel.open(id, defaultTab);
              }}
              onPrefetch={details.prefetch}
            />
          </div>
        )
      ) : list.rows.length === 0 ? (
        <p className="px-5 py-16 text-center text-[14px] text-neutral-400">{props.emptyText}</p>
      ) : (
        <div className={listClass} aria-busy={props.stale}>
          <ClientsTable
            clients={list.rows}
            hrefFor={(id) => listHref(props.query, { path, cliente: id, tab: defaultTab })}
            openId={panel.id}
            onOpen={(id) => {
              panel.open(id, defaultTab);
            }}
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
/** Honor the clicked tab or deep link before falling back to the current list. */
function openingTab(props: Props, id: string | null, preferred: Tab | undefined): Tab {
  if (preferred !== undefined) return preferred;
  if (props.initialId !== null && props.initialId === id) return props.initialTab;
  return panelTab(props.query, undefined);
}
function summaryFromQueue(queue: AttentionQueue, contactId: string): ClientRow | undefined {
  for (const bucket of [queue.urgent, queue.next, queue.contacted, queue.done]) {
    const match = bucket.find((item) => item.contactId === contactId);
    if (match !== undefined) return summaryRowFromTask(match) ?? undefined;
  }
  return undefined;
}
/** The open client's header: from the list, the loaded details, the Pólizas tab or the queue. */
function panelSummary(
  id: string,
  {
    props,
    details,
    list,
  }: {
    props: Props;
    details: ReturnType<typeof useContactDetails>;
    list: Omit<ReturnType<typeof useClientRows>, 'sentinel'>;
  },
): ClientRow | undefined {
  return (
    list.rows.find((row) => row.id === id) ??
    (details.detail?.id === id ? toRow(details.detail) : undefined) ??
    policySummary(props.policies, id) ??
    summaryFromQueue(props.attentionQueue, id)
  );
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
  const summary = panel.id === null ? undefined : panelSummary(panel.id, { props, details, list });
  return (
    <>
      {panel.id === null || summary === undefined ? null : (
        <ClientDrawer
          key={JSON.stringify([panel.id, panel.policyTarget])}
          summary={summary}
          revision={details.revision}
          detail={details.detail?.id === panel.id ? details.detail : undefined}
          error={details.error}
          policyTarget={panel.policyTarget}
          initialTab={openingTab(props, panel.id, panel.preferredTab)}
          hasBotEngine={props.attentionQueue.hasBotEngine}
          queueEntries={props.queueEntries}
          onFollowupChange={props.onFollowupChange}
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
