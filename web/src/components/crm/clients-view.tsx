'use client';

// The clients list and the client panel, kept in the browser so both feel instant: the panel opens in
// the same frame as the click, edits patch the row in place, more rows load as you scroll, and the
// browser's back button closes the panel. Nothing here waits on a full page render.
import { useCallback, useEffect, useRef, useState } from 'react';
import type { JSX } from 'react';
import type { ClientDetail, ClientRow } from '@/lib/crm/clients-data';
import { cachedDetail, loadDetail, loadPage, patchDetail, seedDetail } from './client-cache';
import { ClientDrawer } from './client-drawer';
import type { Tab } from './client-drawer';
import { ClientsTable } from './clients-table';

interface Props {
  initialRows: ClientRow[];
  initialMore: boolean;
  /** The client opened by the URL, rendered on the server. */
  initialOpen: ClientDetail | null;
  initialTab: Tab;
  emptyText: string;
}

const ROW_KEYS = ['name', 'stage', 'client_type', 'lines'] as const;

function urlWithClient(id: string | null): string {
  const url = new URL(window.location.href);
  if (id === null) {
    url.searchParams.delete('cliente');
    url.searchParams.delete('tab');
  } else url.searchParams.set('cliente', id);
  return url.pathname + url.search;
}

export function ClientsView(props: Props): JSX.Element {
  const [rows, setRows] = useState(props.initialRows);
  const [more, setMore] = useState(props.initialMore);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState<string>();
  const [openId, setOpenId] = useState(props.initialOpen?.id ?? null);
  const [detail, setDetail] = useState<ClientDetail | undefined>(props.initialOpen ?? undefined);
  const [detailError, setDetailError] = useState<string>();
  const sentinel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (props.initialOpen !== null) seedDetail(props.initialOpen);
  }, [props.initialOpen]);

  const show = useCallback((id: string | null): void => {
    setOpenId(id);
    setDetailError(undefined);
    if (id === null) return;
    const cached = cachedDetail(id);
    setDetail(cached);
    loadDetail(id).then(
      (d) => {
        setDetail((current) => (current === undefined || current.id === id ? d : current));
      },
      (e: unknown) => {
        setDetailError(e instanceof Error ? e.message : 'No se pudo cargar este cliente.');
      },
    );
  }, []);

  // Back and forward buttons open or close the panel to match the URL.
  useEffect(() => {
    function onPop(): void {
      show(new URL(window.location.href).searchParams.get('cliente'));
    }
    window.addEventListener('popstate', onPop);
    return () => {
      window.removeEventListener('popstate', onPop);
    };
  }, [show]);

  function open(id: string): void {
    if (id === openId) return;
    window.history.pushState(window.history.state, '', urlWithClient(id));
    show(id);
  }

  const close = useCallback((): void => {
    window.history.pushState(window.history.state, '', urlWithClient(null));
    setOpenId(null);
  }, []);

  const prefetch = useCallback((id: string): void => {
    loadDetail(id).catch(() => undefined); // a failed prefetch is retried on click
  }, []);

  function change(patch: Partial<ClientDetail>): void {
    if (openId === null) return;
    patchDetail(openId, patch);
    const rowPatch = Object.fromEntries(ROW_KEYS.filter((k) => k in patch).map((k) => [k, patch[k]]));
    if (Object.keys(rowPatch).length > 0) {
      setRows((rs) => rs.map((r) => (r.id === openId ? { ...r, ...rowPatch } : r)));
    }
  }

  function reload(): void {
    if (openId === null) return;
    const id = openId;
    loadDetail(id, true).then(
      (d) => {
        setDetail((current) => (current?.id === id ? d : current));
      },
      () => undefined,
    );
  }

  // Infinite scroll: the next page loads when the end of the table comes into view.
  useEffect(() => {
    const el = sentinel.current;
    if (el === null || !more || loadingMore || moreError !== undefined) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        observer.disconnect();
        setLoadingMore(true);
        loadPage(new URL(window.location.href).searchParams, rows.length)
          .then((page) => {
            setRows((rs) => [...rs, ...page.rows.filter((r) => !rs.some((x) => x.id === r.id))]);
            setMore(page.more);
          })
          .catch((e: unknown) => {
            setMoreError(e instanceof Error ? e.message : 'No se pudieron cargar más clientes.');
          })
          .finally(() => {
            setLoadingMore(false);
          });
      },
      { rootMargin: '400px' },
    );
    observer.observe(el);
    return () => {
      observer.disconnect();
    };
  }, [more, loadingMore, moreError, rows.length]);

  const summary = rows.find((r) => r.id === openId) ?? (detail?.id === openId ? toRow(detail) : undefined);

  return (
    <>
      {rows.length === 0 ? (
        <p className="px-5 py-16 text-center text-[14px] text-neutral-400">{props.emptyText}</p>
      ) : (
        <div className="overflow-x-auto">
          <ClientsTable
            clients={rows}
            hrefFor={(id) => `/clientes?cliente=${id}`}
            openId={openId}
            onOpen={open}
            onPrefetch={prefetch}
          />
          <div ref={sentinel} aria-hidden className="h-px" />
          {loadingMore ? (
            <p className="py-4 text-center text-[13px] text-neutral-400">Cargando más…</p>
          ) : null}
          {moreError !== undefined ? (
            <p role="alert" className="py-4 text-center text-[13px] text-red-600">
              {moreError}{' '}
              <button type="button" className="underline" onClick={() => { setMoreError(undefined); }}>
                Reintentar
              </button>
            </p>
          ) : null}
        </div>
      )}

      {openId !== null && summary !== undefined ? (
        <ClientDrawer
          key={openId}
          summary={summary}
          detail={detail?.id === openId ? detail : undefined}
          error={detailError}
          initialTab={props.initialOpen?.id === openId ? props.initialTab : 'datos'}
          onClose={close}
          onChange={change}
          onReload={reload}
        />
      ) : null}
    </>
  );
}

function toRow(d: ClientDetail): ClientRow {
  return {
    id: d.id,
    name: d.name,
    wa_id: d.wa_id,
    stage: d.stage,
    client_type: d.client_type,
    lines: d.lines,
    last_contact_at: null,
  };
}
