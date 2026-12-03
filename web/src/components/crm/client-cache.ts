'use client';

// Client details kept in memory while the clients page is open: a hover starts the request, a click
// uses its result. One request per client at a time; edits patch the cached copy.
import { z } from 'zod';
import type { ClientDetail, ClientRow } from '@/lib/crm/clients-data';
import type { Json } from '@/types/database';
import type { Portfolio } from '@/lib/crm/portfolio-types';

const Message = z.object({
  id: z.string(),
  sender: z.enum(['customer', 'bot', 'agent']),
  body: z.string(),
  created_at: z.string(),
  status: z.string(),
  error: z.string().nullable(),
});

const Detail = z.object({
  id: z.string(),
  updated_at: z.string(),
  canEditCommercial: z.boolean(),
  name: z.string(),
  wa_id: z.string().nullable(),
  stage: z.enum(['nuevo', 'en_proceso', 'listo', 'cotizado', 'cerrado']),
  // contact.data is free-form JSON (never null in the database); the panel reads it with toContactData.
  data: z.custom<NonNullable<Json>>((v) => v !== null && v !== undefined),
  bot_paused: z.boolean(),
  client_type: z.enum(['prospecto', 'cliente', 'antiguo_cliente']),
  lines: z.array(z.string()),
  next_contact_on: z.string().nullable(),
  policy_number: z.string().nullable(),
  policy_start_on: z.string().nullable(),
  coverage: z.string().nullable(),
  rfc: z.string().nullable(),
  vin: z.string().nullable(),
  plates: z.string().nullable(),
  messages: z.array(Message),
  lastContact: z.string().nullable(),
  links: z.object({ ids: z.array(z.uuid()), message: z.string().nullable(), mfa: z.boolean() }),
  portfolio: z.custom<Portfolio | null>((v) => v === null || typeof v === 'object'),
}) satisfies z.ZodType<ClientDetail>;

const Row = z.object({
  id: z.string(),
  name: z.string(),
  wa_id: z.string().nullable(),
  stage: z.enum(['nuevo', 'en_proceso', 'listo', 'cotizado', 'cerrado']),
  client_type: z.enum(['prospecto', 'cliente', 'antiguo_cliente']),
  lines: z.array(z.string()),
  last_contact_at: z.string().nullable(),
}) satisfies z.ZodType<ClientRow>;

const Page = z.object({ rows: z.array(Row), more: z.boolean() });

export interface ClientCache {
  readonly scope: string;
  seed(detail: ClientDetail): void;
  get(id: string): ClientDetail | undefined;
  load(id: string, fresh?: boolean): Promise<ClientDetail>;
  patch(id: string, patch: Partial<ClientDetail>): void;
}

/** Owned by one signed-in list instance. Nothing survives a different session/list instance. */
export function createClientCache(
  scope: string,
  fetcher: typeof fetch = fetch,
  api = '/api/clientes',
): ClientCache {
  const details = new Map<string, ClientDetail>();
  const inflight = new Map<string, Promise<ClientDetail>>();
  function load(id: string, fresh = false): Promise<ClientDetail> {
    const cached = details.get(id);
    if (cached !== undefined && !fresh) return Promise.resolve(cached);
    const running = inflight.get(id);
    if (running !== undefined && !fresh) return running;
    const request: Promise<ClientDetail> = fetcher(`${api}/${encodeURIComponent(id)}`, {
      cache: 'no-store',
    })
      .then(async (res) => {
        const json: unknown = await res.json().catch(() => ({}));
        const parsed = Detail.safeParse(json);
        if (!res.ok || !parsed.success || parsed.data.id !== id)
          throw new Error('No se pudo cargar este contacto.');
        if (inflight.get(id) === request) details.set(id, parsed.data);
        return parsed.data;
      })
      .finally(() => {
        if (inflight.get(id) === request) inflight.delete(id);
      });
    inflight.set(id, request);
    return request;
  }
  return {
    scope,
    seed: (detail) => {
      details.set(detail.id, detail);
    },
    get: (id) => details.get(id),
    load,
    patch: (id, patch) => {
      const cached = details.get(id);
      if (cached !== undefined) details.set(id, { ...cached, ...patch });
    },
  };
}

interface DetailReceiver {
  value(detail: ClientDetail | undefined): void;
  error(message: string | undefined): void;
}
/** One selected contact owns the result: older successes and failures cannot replace it. */
export function createDetailLoader(
  cache: ClientCache,
  receive: DetailReceiver,
): { select(id: string | null, fresh?: boolean): Promise<boolean> } {
  let generation = 0;
  async function select(id: string | null, fresh = false): Promise<boolean> {
    const token = ++generation;
    receive.error(undefined);
    receive.value(id === null ? undefined : cache.get(id));
    if (id === null) return false;
    try {
      const detail = await cache.load(id, fresh);
      if (token !== generation) return false;
      receive.value(detail);
      return true;
    } catch {
      if (token === generation)
        receive.error('No se pudo cargar el contacto; actualiza para reintentar.');
      return false;
    }
  }
  return { select };
}

export async function loadPage(
  params: URLSearchParams,
  offset: number,
  api = '/api/clientes',
): Promise<{ rows: ClientRow[]; more: boolean }> {
  const query = new URLSearchParams(params);
  query.delete('cliente');
  query.delete('tab');
  query.set('desde', String(offset));
  const res = await fetch(`${api}?${query.toString()}`, { cache: 'no-store' });
  const json: unknown = await res.json().catch(() => ({}));
  const parsed = Page.safeParse(json);
  if (!res.ok || !parsed.success) throw new Error('No se pudieron cargar más contactos.');
  return parsed.data;
}
