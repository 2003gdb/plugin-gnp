'use client';

// Client details kept in memory while the clients page is open: a hover starts the request, a click
// uses its result. One request per client at a time; edits patch the cached copy.
import { z } from 'zod';
import { PORTFOLIO_STATES } from '@/lib/crm/carrier-status';
import type { ClientDetail, ClientRow } from '@/lib/crm/client-types';
import type { FilterPage } from './filter-cache';
import { REASONS } from '@/lib/crm/attention-reasons';
import type { Portfolio } from '@/lib/crm/portfolio-types';
import type { PolicyListRow } from '@/lib/crm/policies-list';
import { isOpportunity } from '@/lib/crm/opportunities';

const Detail = z.object({
  id: z.string(),
  updated_at: z.string(),
  canEditCommercial: z.boolean(),
  name: z.string(),
  wa_id: z.string().nullable(),
  phone: z.string().nullable().optional(),
  client_type: z.enum(['prospecto', 'cliente', 'antiguo_cliente']),
  lines: z.array(z.string()),
  links: z.object({ ids: z.array(z.uuid()), message: z.string().nullable(), mfa: z.boolean() }),
  portfolio: z.custom<Portfolio | null>((v) => v === null || typeof v === 'object'),
}) satisfies z.ZodType<ClientDetail>;

const Row = z.object({
  insurers: z.array(z.string()),
  lines: z.array(z.string()).optional(),
  age: z.number().nullable().optional(),
  income_range: z.string().nullable().optional(),
  dependents: z.number().optional(),
  id: z.string(),
  name: z.string(),
  wa_id: z.string().nullable(),
  phone: z.string().nullable().optional(),
  client_type: z.enum(['prospecto', 'cliente', 'antiguo_cliente']),
  policy: z
    .object({
      insurer: z.string(),
      end_on: z.string().nullable(),
      number: z.string().nullable(),
      payment: z.string().nullable(),
      more: z.number(),
      possibleCancellation: z.boolean(),
    })
    .nullable(),
  portfolioState: z.enum(PORTFOLIO_STATES).optional(),
  urgencyDays: z.number().nullable().optional(),
  urgencyReason: z.string().nullable().optional(),
}) satisfies z.ZodType<ClientRow>;

const Counts = z.record(z.enum(REASONS), z.number());
const Metadata = z.object({
  counts: Counts,
  insurers: z.array(z.string()),
  opportunities: z.array(z.string()).transform((values) => values.filter(isOpportunity)),
});
export async function loadListMetadata(api: string): Promise<z.infer<typeof Metadata>> {
  const response = await fetch(api + '?metadatos=1', { cache: 'no-store' });
  if (!response.ok) throw new Error('No se pudieron actualizar los filtros.');
  return Metadata.parse(await response.json());
}

const PolicyRow = z.object({
  id: z.string(),
  contactId: z.string(),
  clientName: z.string(),
  phone: z.string().nullable(),
  waId: z.string().nullable(),
  clientType: z.enum(['prospecto', 'cliente', 'antiguo_cliente']),
  number: z.string().nullable(),
  line: z.string().nullable(),
  insurer: z.string(),
  state: z.enum(PORTFOLIO_STATES),
  urgencyRank: z.number(),
  urgencyDays: z.number().nullable(),
  urgencyReason: z.string().nullable(),
  endOn: z.string().nullable(),
  cancelled: z.boolean(),
}) satisfies z.ZodType<PolicyListRow>;

const Page = z.object({
  rows: z.array(Row),
  more: z.boolean(),
  policies: z.array(PolicyRow).optional(),
  attention: z
    .object({
      counts: Counts,
      byReason: z
        .partialRecord(
          z.enum(REASONS),
          z.array(z.object({ id: z.string(), since: z.string().nullable() })),
        )
        .optional(),
      addedProspects: z.boolean().optional(),
      info: z.record(
        z.string(),
        z.object({ reason: z.enum(REASONS), since: z.string().nullable() }),
      ),
    })
    .optional(),
});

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
type DetailLoad = 'cached' | 'refresh' | 'after-save';

/** One selected contact owns the result: older successes and failures cannot replace it. */
export function createDetailLoader(
  cache: ClientCache,
  receive: DetailReceiver,
): { select(id: string | null, mode?: DetailLoad): Promise<boolean> } {
  let generation = 0;
  async function select(id: string | null, mode: DetailLoad = 'cached'): Promise<boolean> {
    const token = ++generation;
    receive.error(undefined);
    // After a save, opening a second upload against the old portfolio would miss the new policy.
    receive.value(id === null || mode === 'after-save' ? undefined : cache.get(id));
    if (id === null) return false;
    try {
      const detail = await cache.load(id, mode !== 'cached');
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
): Promise<FilterPage> {
  const query = new URLSearchParams(params);
  query.delete('cliente');
  query.delete('tab');
  query.set('desde', String(offset));
  const res = await fetch(`${api}?${query.toString()}`, { cache: 'no-store' });
  const json: unknown = await res.json().catch(() => ({}));
  const parsed = Page.safeParse(json);
  if (!res.ok || !parsed.success || (query.has('atender') && parsed.data.attention === undefined))
    throw new Error('No se pudieron cargar los contactos.');
  return parsed.data;
}
