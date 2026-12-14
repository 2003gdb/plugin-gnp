'use client';

// The client card from Clientes, opened over Finanzas. ?cliente= keeps it in the URL, so back and
// refresh work like in Clientes.
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState, type JSX } from 'react';
import type { ClientDetail, ClientRow } from '@/lib/crm/clients-data';
import { listPaths } from '@/lib/crm/list-query';
import { createClientCache, createDetailLoader } from '@/components/crm/client-cache';
import { ClientDrawer } from '@/components/crm/client-drawer';
import { toRow } from '@/components/crm/client-row';

export interface ClientPanelProps {
  /** Same cache scope as Clientes: the agent, or admin:<admin>:<agent> in "ver como". */
  scope: string;
  viewAs?: string | undefined;
  hasBotEngine: boolean;
}
interface Opened {
  id: string;
  name: string;
}

function urlWith(id: string | null): string {
  const url = new URL(window.location.href);
  url.searchParams.delete('tab');
  if (id === null) url.searchParams.delete('cliente');
  else {
    url.searchParams.set('cliente', id);
    url.searchParams.set('tab', 'cotizacion');
  }
  return url.pathname + url.search;
}
function clientInUrl(): string | null {
  return new URL(window.location.href).searchParams.get('cliente');
}
/** Header until the card loads: the name Finanzas already knows. */
function placeholder({ id, name }: Opened): ClientRow {
  return { id, name, wa_id: null, client_type: 'cliente', insurers: [], policy: null };
}

/** Opens the card named in the URL on load, and follows back/forward. */
function useUrlClient(show: (next: Opened | null) => void): void {
  useEffect(() => {
    function sync(): void {
      const id = clientInUrl();
      show(id === null ? null : { id, name: '' });
    }
    if (clientInUrl() !== null) sync();
    window.addEventListener('popstate', sync);
    return () => {
      window.removeEventListener('popstate', sync);
    };
  }, [show]);
}

export function useClientPanel(props: ClientPanelProps): {
  open: (id: string, name: string) => void;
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
  const show = useCallback(
    (next: Opened | null): void => {
      setOpened(next);
      void loader.select(next?.id ?? null, 'refresh');
    },
    [loader],
  );
  useUrlClient(show);

  function open(id: string, name: string): void {
    window.history.pushState(null, '', urlWith(id));
    show({ id, name });
  }
  function close(): void {
    window.history.pushState(null, '', urlWith(null));
    show(null);
  }
  if (opened === null) return { open, panel: null };
  const current = detail?.id === opened.id ? detail : undefined;
  return {
    open,
    panel: (
      <ClientDrawer
        key={opened.id}
        summary={current === undefined ? placeholder(opened) : toRow(current)}
        detail={current}
        revision={revision}
        error={error}
        initialTab="cotizacion"
        hasBotEngine={props.hasBotEngine}
        viewAs={props.viewAs}
        onClose={close}
        onChange={(patch) => {
          cache.patch(opened.id, patch);
          setDetail((value) => (value?.id === opened.id ? { ...value, ...patch } : value));
        }}
        onReload={() => {
          void loader.select(opened.id, 'after-save').then((loaded) => {
            if (!loaded) return;
            setRevision((value) => value + 1);
            router.refresh(); // an edited prima or commission changes the figures behind the card
          });
        }}
      />
    ),
  };
}
