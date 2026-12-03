// The clients list state lives in the URL: tab (client type, or "Por atender"), stage and insurer
// filters, search and the open client.
import { CLIENT_TYPES, STAGES } from '@/types';
import type { ClientType, Stage } from '@/types';
import { REASONS, type Reason } from './attention-reasons';

/** The "Por atender" tab: every bot conversation that needs César, or one reason only. */
export type AttentionFilter = 'todas' | Reason;

export interface ListQuery {
  type: ClientType | null;
  stage: Stage | null;
  /** An insurer name as stored in contacts.insurers (GNP, Quálitas…); the list comes from the data. */
  insurer: string | null;
  q: string;
  /** Set on the "Por atender" tab; the other filters do not apply there. */
  attention: AttentionFilter | null;
}

const first = (v: string | string[] | undefined): string | undefined =>
  Array.isArray(v) ? v[0] : v;

function parseAttention(value: string | undefined): AttentionFilter | null {
  if (value === 'todas') return 'todas';
  return REASONS.find((r) => r === value) ?? null;
}

export function parseListQuery(params: Record<string, string | string[] | undefined>): ListQuery {
  const type = CLIENT_TYPES.find((t) => t.value === first(params['tipo']))?.value ?? null;
  const stage = STAGES.find((s) => s.value === first(params['etapa']))?.value ?? null;
  const insurer = (first(params['aseguradora']) ?? '').trim().slice(0, 60);
  const q = (first(params['q']) ?? '').trim().slice(0, 80);
  const attention = parseAttention(first(params['atender']));
  return { type, stage, insurer: insurer === '' ? null : insurer, q, attention };
}

/** True when any filter or search narrows the list. */
export const isFiltered = (query: ListQuery): boolean =>
  query.type !== null || query.stage !== null || query.insurer !== null || query.q !== '';

/** One string per list state: a change starts a fresh list. */
export const listKey = (query: ListQuery): string =>
  [query.type ?? '', query.stage ?? '', query.insurer ?? '', query.q, query.attention ?? ''].join(
    '|',
  );

/** The list page (/clientes, or an admin's "ver como") with this list state, plus the open client. */
export function listHref(
  query: ListQuery,
  { cliente, path = '/clientes' }: { cliente?: string; path?: string | undefined } = {},
): string {
  const params = new URLSearchParams();
  if (query.type !== null) params.set('tipo', query.type);
  if (query.stage !== null) params.set('etapa', query.stage);
  if (query.insurer !== null) params.set('aseguradora', query.insurer);
  if (query.q !== '') params.set('q', query.q);
  if (query.attention !== null) params.set('atender', query.attention);
  if (cliente !== undefined) params.set('cliente', cliente);
  const s = params.toString();
  return s === '' ? path : `${path}?${s}`;
}

/** The client panel's tabs, also kept in the URL (?tab=). */
export type Tab = 'datos' | 'cotizacion' | 'finanzas' | 'conversacion' | 'expedientes';
export function parseTab(value: string | string[] | undefined): Tab {
  if (
    value === 'cotizacion' ||
    value === 'finanzas' ||
    value === 'conversacion' ||
    value === 'expedientes'
  )
    return value;
  return 'datos';
}

/** Where the portal's pages live: the agent's own, or an admin's "ver como" of one agent. */
export interface ListPaths {
  /** Prefix of every page: '' for the agent, /admin/ver/<agent> for an admin. */
  readonly base: string;
  /** The clients list. */
  readonly path: string;
  /** The clients list API (next pages, one client's panel). */
  readonly api: string;
  /** Engine case pages, followed by /<conversation>. */
  readonly cases: string;
}
export function listPaths(viewAs?: string): ListPaths {
  if (viewAs === undefined)
    return { base: '', path: '/clientes', api: '/api/clientes', cases: '/clientes/casos' };
  const base = `/admin/ver/${viewAs}`;
  return {
    base,
    path: `${base}/clientes`,
    api: `/api/admin/ver/${viewAs}/clientes`,
    cases: `${base}/casos`,
  };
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

/** The "Por atender" tab: no other filter, every reason. */
export const ATTENTION_QUERY: ListQuery = {
  type: null,
  stage: null,
  insurer: null,
  q: '',
  attention: 'todas',
};

/** The panel tab to open: the one in the URL; on "Por atender", Expedientes, where César answers. */
export const panelTab = (query: ListQuery, raw: string | string[] | undefined): Tab =>
  raw === undefined && query.attention !== null ? 'expedientes' : parseTab(raw);
