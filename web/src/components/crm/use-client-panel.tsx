'use client';

// Open the client card over a CRM view. The URL keeps the selected client and tab on reload.
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState, type JSX } from 'react';
import type { ClientDetail, ClientRow } from '@/lib/crm/client-types';
import { listPaths, parseTab, type Tab } from '@/lib/crm/list-query';
import type { FollowupStatusPatch, QueueEntry } from './attention-v2/helpers';
import { createClientCache, createDetailLoader } from './client-cache';
import { ClientDrawer } from './client-drawer';
import { toRow } from './client-row';

export interface ClientPanelProps {
  /** Same cache scope as Clientes: the agent, or admin:<admin>:<agent> in "ver como". */
  scope: string;
  viewAs?: string | undefined;
  hasBotEngine: boolean;
}
interface PanelFocus {
  tab: Tab;
  policyTarget?: { id: string | null; number: string | null; cancellation: boolean } | undefined;
}
interface Opened extends PanelFocus {
  id: string;
  name: string;
}

function urlWith(client: Opened | null): string {
  const url = new URL(window.location.href);
  url.searchParams.delete('tab');
  if (client === null) url.searchParams.delete('cliente');
  else {
    url.searchParams.set('cliente', client.id);
    url.searchParams.set('tab', client.tab);
  }
  return url.pathname + url.search;
}
function clientInUrl(): Opened | null {
  const params = new URLSearchParams(window.location.search);
  const id = params.get('cliente');
  const rawTab = params.get('tab');
  return id === null
    ? null
    : { id, name: '', tab: rawTab === null ? 'cotizacion' : parseTab(rawTab) };
}
/** Use the name already on screen while the rest of the card loads. */
function placeholder({ id, name }: Opened): ClientRow {
  return {
    id,
    name: name === '' ? 'Ficha del cliente' : name,
    wa_id: null,
    client_type: 'cliente',
    insurers: [],
    policy: null,
  };
}

/** Opens the card named in the URL on load, and follows back/forward. */
function useUrlClient(show: (next: Opened | null) => void): void {
  useEffect(() => {
    function sync(): void {
      show(clientInUrl());
    }
    if (clientInUrl() !== null) sync();
    window.addEventListener('popstate', sync);
    return () => {
      window.removeEventListener('popstate', sync);
    };
  }, [show]);
}

export function useClientPanel(
  props: ClientPanelProps & {
    reusePrefetch?: boolean;
    queueEntries?: readonly QueueEntry[];
    onFollowupChange?: (patch: FollowupStatusPatch) => void;
    onSaved?: () => void;
  },
): {
  open: (id: string, name: string, focus?: PanelFocus) => void;
  prefetch: (id: string) => void;
  panel: JSX.Element | null;
} {
  const router = useRouter();
  const [cache] = useState(() =>
    createClientCache(props.scope, fetch, listPaths(props.viewAs).api),
  );
  const [opened, setOpened] = useState<Opened | null>(null);
  const [detail, setDetail] = useState<ClientDetail>();
  const [error, setError] = useState<string>();
  const [revision, setRevision] = useState(0);
  const [loader] = useState(() => createDetailLoader(cache, { value: setDetail, error: setError }));
  const mode = props.reusePrefetch === true ? 'cached' : 'refresh';
  const show = useCallback(
    (next: Opened | null): void => {
      setOpened(next);
      void loader.select(next?.id ?? null, mode);
    },
    [loader, mode],
  );
  useUrlClient(show);

  function open(id: string, name: string, focus: PanelFocus = { tab: 'cotizacion' }): void {
    const next = { id, name, ...focus };
    window.history.pushState(null, '', urlWith(next));
    show(next);
  }
  function close(): void {
    window.history.pushState(null, '', urlWith(null));
    show(null);
  }
  function prefetch(id: string): void {
    void cache.load(id).catch(() => undefined);
  }
  if (opened === null) return { open, prefetch, panel: null };
  const current = detail?.id === opened.id ? detail : undefined;
  return {
    open,
    prefetch,
    panel: (
      <ClientDrawer
        key={JSON.stringify([opened.id, opened.tab, opened.policyTarget])}
        summary={current === undefined ? placeholder(opened) : toRow(current)}
        detail={current}
        revision={revision}
        error={error}
        initialTab={opened.tab}
        policyTarget={opened.policyTarget}
        queueEntries={props.queueEntries}
        onFollowupChange={props.onFollowupChange}
        hasBotEngine={props.hasBotEngine}
        viewAs={props.viewAs}
        onClose={close}
        onChange={(patch) => {
          cache.patch(opened.id, patch);
          setDetail((value) => (value?.id === opened.id ? { ...value, ...patch } : value));
          props.onSaved?.();
        }}
        onReload={() => {
          void loader.select(opened.id, 'after-save').then((loaded) => {
            if (!loaded) return;
            setRevision((value) => value + 1);
            router.refresh();
          });
        }}
      />
    ),
  };
}
