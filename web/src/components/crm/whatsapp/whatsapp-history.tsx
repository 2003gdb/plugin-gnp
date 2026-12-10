'use client';

// Loads and shows the client's WhatsApp history; the reply box acts on the newest conversation.
import Link from 'next/link';
import { useCallback, useEffect, useState, type JSX } from 'react';
import { loadWhatsAppHistory, type WhatsAppHistory } from '@/app/actions/whatsapp-tab';
import { Button, ErrorText, Spinner } from '@/components/ui';
import { buildTimeline, currentConversation } from '@/lib/crm/whatsapp-timeline';
import { ISSUE_TEXT, type PortalIssue } from '@/lib/engine-portal/result';
import { WhatsAppComposer } from './whatsapp-composer';
import { WhatsAppMessages } from './whatsapp-messages';

type Loaded =
  | { state: 'loading' }
  | { state: 'failed'; issue: PortalIssue | 'unexpected' }
  | { state: 'ready'; value: WhatsAppHistory };

export function NoMessages(): JSX.Element {
  return (
    <p className="py-8 text-center text-sm text-neutral-500">
      Aún no hay mensajes con este cliente.
    </p>
  );
}

/** The bot conversations need the second factor (Erick's rule); this is the only place that asks for it. */
export function VerifyAccess(): JSX.Element {
  return (
    <div className="space-y-3 rounded-xl border border-neutral-200 p-4 text-center">
      <p className="text-sm text-neutral-700">Confirma tu acceso para ver los mensajes.</p>
      <Link
        href="/verificar"
        className="press inline-flex h-9 items-center rounded-lg bg-neutral-900 px-4 text-sm font-medium text-white"
      >
        Verificar
      </Link>
    </div>
  );
}

async function fetchHistory(ids: string[], viewAs: string | undefined): Promise<Loaded> {
  try {
    const result = await loadWhatsAppHistory(ids, viewAs);
    return result.ok
      ? { state: 'ready', value: result.value }
      : { state: 'failed', issue: result.error };
  } catch {
    return { state: 'failed', issue: 'unexpected' };
  }
}

function useHistory(key: string, viewAs: string | undefined) {
  const [loaded, setLoaded] = useState<Loaded>({ state: 'loading' });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let current = true;
    void fetchHistory(key === '' ? [] : key.split(','), viewAs).then((next) => {
      if (current) setLoaded(next);
    });
    return () => {
      current = false;
    };
  }, [key, viewAs, attempt]);
  /** After an action: refresh in place, without the spinner. */
  const reload = useCallback(async (): Promise<void> => {
    setLoaded(await fetchHistory(key === '' ? [] : key.split(','), viewAs));
  }, [key, viewAs]);
  function retry(): void {
    setLoaded({ state: 'loading' });
    setAttempt((n) => n + 1);
  }
  return { loaded, reload, retry };
}

function LoadFailed({
  issue,
  retry,
}: {
  issue: PortalIssue | 'unexpected';
  retry: () => void;
}): JSX.Element {
  if (issue === 'mfa') return <VerifyAccess />;
  return (
    <div className="space-y-2">
      <ErrorText>
        No se pudieron cargar los mensajes.
        {issue === 'unexpected' ? '' : ` ${ISSUE_TEXT[issue]}`}
      </ErrorText>
      <Button variant="secondary" className="w-auto" onClick={retry}>
        Reintentar
      </Button>
    </div>
  );
}

export function WhatsAppHistoryView({
  conversationIds,
  viewAs,
}: {
  conversationIds: readonly string[];
  viewAs: string | undefined;
}): JSX.Element {
  const { loaded, reload, retry } = useHistory(conversationIds.join(','), viewAs);
  if (loaded.state === 'loading') return <Spinner label="Cargando mensajes" />;
  if (loaded.state === 'failed') return <LoadFailed issue={loaded.issue} retry={retry} />;
  const items = buildTimeline(loaded.value.conversations);
  const current = currentConversation(loaded.value.conversations);
  return (
    <div className="space-y-3">
      {items.length === 0 ? <NoMessages /> : <WhatsAppMessages items={items} />}
      {current !== null && loaded.value.canControl ? (
        <WhatsAppComposer
          key={current.status.conversation_id}
          status={current.status}
          reload={reload}
        />
      ) : null}
    </div>
  );
}
