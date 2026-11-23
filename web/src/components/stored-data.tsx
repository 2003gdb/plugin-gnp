'use client';

// /probar?datos=1: the test chat beside what the database holds for the simulated customer.
// For us, not for agents: raw columns, refreshed after every message and every reset.
import { useCallback, useEffect, useState } from 'react';
import type { JSX } from 'react';
import { z } from 'zod';
import { TestChat } from '@/components/test-chat';

const StoredMessage = z.object({
  sender: z.string(),
  body: z.string(),
  created_at: z.string(),
  status: z.string().nullable(),
  error: z.string().nullable(),
});
const StoredContact = z.object({
  name: z.string().nullable(),
  stage: z.string(),
  data: z.unknown(),
  bot_paused: z.boolean(),
  bot_version: z.unknown(),
  created_at: z.string(),
  last_message_at: z.string().nullable(),
});
const Stored = z.object({
  messages: z.array(StoredMessage),
  contact: StoredContact.nullable(),
});
type Stored = z.infer<typeof Stored>;

type Load = { state: 'loading' } | { state: 'error'; message: string } | { state: 'ok'; stored: Stored };

async function fetchStored(): Promise<Stored> {
  const res = await fetch('/api/simulador', { cache: 'no-store' });
  const json: unknown = await res.json().catch(() => ({}));
  const parsed = Stored.safeParse(json);
  if (!res.ok || !parsed.success) throw new Error('No pudimos leer la base de datos');
  return parsed.data;
}

/** Chat and data panel side by side; the panel reloads each time the chat changes something. */
export function ChatWithStoredData(): JSX.Element {
  const [version, setVersion] = useState(0);
  const bump = useCallback(() => {
    setVersion((v) => v + 1);
  }, []);
  return (
    <div className="grid gap-6 md:grid-cols-2">
      <TestChat onUpdate={bump} />
      <StoredData version={version} />
    </div>
  );
}

function StoredData({ version }: { version: number }): JSX.Element {
  const [load, setLoad] = useState<Load>({ state: 'loading' });
  useEffect(() => {
    let active = true;
    fetchStored()
      .then((stored) => {
        if (active) setLoad({ state: 'ok', stored });
      })
      .catch((e: unknown) => {
        if (active)
          setLoad({ state: 'error', message: e instanceof Error ? e.message : 'Error' });
      });
    return () => {
      active = false;
    };
  }, [version]);

  return (
    <section className="space-y-4 text-sm" aria-live="polite">
      <h2 className="text-base font-semibold">Lo que se guardó</h2>
      {load.state === 'loading' ? <p className="text-neutral-500">Cargando...</p> : null}
      {load.state === 'error' ? (
        <p role="alert" className="text-red-700">
          {load.message}
        </p>
      ) : null}
      {load.state === 'ok' ? <StoredView stored={load.stored} /> : null}
    </section>
  );
}

function StoredView({ stored }: { stored: Stored }): JSX.Element {
  const { contact, messages } = stored;
  if (contact === null)
    return <p className="text-neutral-500">Nada todavía: no hay contacto de prueba.</p>;
  const { data, ...columns } = contact;
  return (
    <>
      <Block title="contacts (fila del cliente)">{JSON.stringify(columns, null, 2)}</Block>
      <Block title="contacts.data (lo que anotó el bot)">{JSON.stringify(data, null, 2)}</Block>
      <div className="space-y-1">
        <h3 className="font-medium text-neutral-500">messages ({messages.length})</h3>
        <ol className="space-y-1 font-mono text-xs">
          {messages.map((m, i) => (
            <li key={i} className="rounded border border-neutral-200 px-2 py-1">
              <span className="font-semibold">{m.sender}</span> · {m.status ?? '—'}
              {m.error !== null ? <span className="text-red-700"> · {m.error}</span> : null}
              <div className="whitespace-pre-wrap text-neutral-700">{m.body}</div>
            </li>
          ))}
        </ol>
      </div>
    </>
  );
}

function Block({ title, children }: { title: string; children: string }): JSX.Element {
  return (
    <div className="space-y-1">
      <h3 className="font-medium text-neutral-500">{title}</h3>
      <pre className="overflow-x-auto rounded bg-neutral-100 p-3 font-mono text-xs">{children}</pre>
    </div>
  );
}
