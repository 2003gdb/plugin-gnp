'use client';

// Client details kept in memory while the clients page is open: a hover starts the request, a click
// uses its result. One request per client at a time; edits patch the cached copy.
import { z } from 'zod';
import type { ClientDetail, ClientRow } from '@/lib/crm/clients-data';
import type { Json } from '@/types/database';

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
  name: z.string(),
  wa_id: z.string(),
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
}) satisfies z.ZodType<ClientDetail>;

const Row = z.object({
  id: z.string(),
  name: z.string(),
  wa_id: z.string(),
  stage: z.enum(['nuevo', 'en_proceso', 'listo', 'cotizado', 'cerrado']),
  client_type: z.enum(['prospecto', 'cliente', 'antiguo_cliente']),
  lines: z.array(z.string()),
  last_contact_at: z.string().nullable(),
}) satisfies z.ZodType<ClientRow>;

const Page = z.object({ rows: z.array(Row), more: z.boolean() });

const details = new Map<string, ClientDetail>();
const inflight = new Map<string, Promise<ClientDetail>>();

export function seedDetail(detail: ClientDetail): void {
  details.set(detail.id, detail);
}

export function cachedDetail(id: string): ClientDetail | undefined {
  return details.get(id);
}

/** Loads (or reuses) a client's detail. `fresh` skips the cached copy (after sending a message). */
export function loadDetail(id: string, fresh = false): Promise<ClientDetail> {
  const cached = details.get(id);
  if (cached !== undefined && !fresh) return Promise.resolve(cached);
  const running = inflight.get(id);
  if (running !== undefined) return running;
  const request = fetch(`/api/clientes/${encodeURIComponent(id)}`, { cache: 'no-store' })
    .then(async (res) => {
      const json: unknown = await res.json().catch(() => ({}));
      const parsed = Detail.safeParse(json);
      if (!res.ok || !parsed.success) throw new Error('No se pudo cargar este cliente.');
      details.set(id, parsed.data);
      return parsed.data;
    })
    .finally(() => {
      inflight.delete(id);
    });
  inflight.set(id, request);
  return request;
}

/** Keeps the cached copy in step with an autosaved edit, so reopening shows it. */
export function patchDetail(id: string, patch: Partial<ClientDetail>): void {
  const cached = details.get(id);
  if (cached !== undefined) details.set(id, { ...cached, ...patch });
}

export async function loadPage(
  params: URLSearchParams,
  offset: number,
): Promise<{ rows: ClientRow[]; more: boolean }> {
  const query = new URLSearchParams(params);
  query.delete('cliente');
  query.delete('tab');
  query.set('desde', String(offset));
  const res = await fetch(`/api/clientes?${query.toString()}`, { cache: 'no-store' });
  const json: unknown = await res.json().catch(() => ({}));
  const parsed = Page.safeParse(json);
  if (!res.ok || !parsed.success) throw new Error('No se pudieron cargar más clientes.');
  return parsed.data;
}
