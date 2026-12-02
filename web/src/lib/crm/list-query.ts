// The clients list state lives in the URL: tab (client type), stage and insurer filters, search and the
// open client.
import { CLIENT_TYPES, STAGES } from '@/types';
import type { ClientType, Stage } from '@/types';

export interface ListQuery {
  type: ClientType | null;
  stage: Stage | null;
  /** An insurer name as stored in contacts.insurers (GNP, Quálitas…); the list comes from the data. */
  insurer: string | null;
  q: string;
}

const first = (v: string | string[] | undefined): string | undefined =>
  Array.isArray(v) ? v[0] : v;

export function parseListQuery(params: Record<string, string | string[] | undefined>): ListQuery {
  const type = CLIENT_TYPES.find((t) => t.value === first(params['tipo']))?.value ?? null;
  const stage = STAGES.find((s) => s.value === first(params['etapa']))?.value ?? null;
  const insurer = (first(params['aseguradora']) ?? '').trim().slice(0, 60);
  const q = (first(params['q']) ?? '').trim().slice(0, 80);
  return { type, stage, insurer: insurer === '' ? null : insurer, q };
}

/** True when any filter or search narrows the list. */
export const isFiltered = (query: ListQuery): boolean =>
  query.type !== null || query.stage !== null || query.insurer !== null || query.q !== '';

/** One string per list state: a change starts a fresh list. */
export const listKey = (query: ListQuery): string =>
  [query.type ?? '', query.stage ?? '', query.insurer ?? '', query.q].join('|');

/** /clientes with this list state, plus the open client when given. */
export function listHref(query: ListQuery, cliente?: string): string {
  const params = new URLSearchParams();
  if (query.type !== null) params.set('tipo', query.type);
  if (query.stage !== null) params.set('etapa', query.stage);
  if (query.insurer !== null) params.set('aseguradora', query.insurer);
  if (query.q !== '') params.set('q', query.q);
  if (cliente !== undefined) params.set('cliente', cliente);
  const s = params.toString();
  return s === '' ? '/clientes' : `/clientes?${s}`;
}

/**
 * The `ilike` pattern for `contacts.search_text`, normalized the same way the database builds that
 * column: lowercase, no accents, no dashes (plates). Wildcards and PostgREST separators are dropped.
 */
export function searchPattern(q: string): string | null {
  const clean = q
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/-/g, '')
    .replace(/[,()%_*\\:."']/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return clean === '' ? null : `%${clean}%`;
}
