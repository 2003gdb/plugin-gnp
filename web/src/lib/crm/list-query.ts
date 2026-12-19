// The clients list state lives in the URL: tab (client type, or "Por atender"), insurer filter,
// search and the open client.
import { CLIENT_TYPES, LINES } from '@/types';
import type { ClientType, Line } from '@/types';
import { REASONS, type Reason } from './attention-reasons';
import { isPortfolioState, type PortfolioState } from './carrier-status';
import { normalizeSearch } from './fuzzy';
import { OPPORTUNITIES, type Opportunity } from './opportunities';

/** The "Por atender" tab: every bot conversation that needs César, or one reason only. */
export type AttentionFilter = 'todas' | Reason;

export interface ListQuery {
  type: ClientType | null;
  /** An insurer name as stored in contacts.insurers (GNP, Quálitas…); the list comes from the data. */
  insurer: string | null;
  q: string;
  /** Set on the "Por atender" tab; the other filters do not apply there. */
  attention: AttentionFilter | null;
  /** Optional honest 4-state portfolio filter (`?estado=por_renovar|cancelada|bien|sin_datos`). */
  estado?: PortfolioState | null | undefined;
  /** Optional insurance line filter (`?ramo=autos|vida|gastos_medicos…`), on contracted policies. */
  line?: Line | null | undefined;
  /** The Pólizas tab (`?vista=polizas`): one row per policy instead of one per client. */
  view?: 'polizas' | null | undefined;
  /** Sales opportunities (`?oportunidad=sin_gmm,sin_vida`): a client must have all of them. */
  opps?: readonly Opportunity[] | undefined;
}

const first = (v: string | string[] | undefined): string | undefined =>
  Array.isArray(v) ? v[0] : v;

function parseAttention(value: string | undefined): AttentionFilter | null {
  if (value === 'todas') return 'todas';
  return REASONS.find((r) => r === value) ?? null;
}

const parseLine = (value: string | undefined): Line | null =>
  LINES.find((l) => l.value === value)?.value ?? null;

/** Known opportunities only, each once, in the menu's order. */
const parseOpps = (value: string | undefined): Opportunity[] => {
  const picked = new Set((value ?? '').split(','));
  return OPPORTUNITIES.map((o) => o.value).filter((o) => picked.has(o));
};

export function parseListQuery(params: Record<string, string | string[] | undefined>): ListQuery {
  const type = CLIENT_TYPES.find((t) => t.value === first(params['tipo']))?.value ?? null;
  const insurer = (first(params['aseguradora']) ?? '').trim().slice(0, 60);
  const q = (first(params['q']) ?? '').trim().slice(0, 80);
  const attention = parseAttention(first(params['atender']));
  return {
    type,
    insurer: insurer === '' ? null : insurer,
    q,
    attention,
    ...optionalFilters(params),
  };
}

/** Filters left out of the query when unset, so older links and tests keep their shape. */
function optionalFilters(
  params: Record<string, string | string[] | undefined>,
): Pick<ListQuery, 'estado' | 'line' | 'view' | 'opps'> {
  const rawEstado = first(params['estado']);
  const estado = isPortfolioState(rawEstado) ? rawEstado : null;
  const line = parseLine(first(params['ramo']));
  const view = first(params['vista']) === 'polizas' ? 'polizas' : null;
  const opps = parseOpps(first(params['oportunidad']));
  return {
    ...(estado !== null ? { estado } : {}),
    ...(line !== null ? { line } : {}),
    ...(view !== null ? { view } : {}),
    ...(opps.length > 0 ? { opps } : {}),
  };
}

/** True when any filter or search narrows the list. */
export const isFiltered = (query: ListQuery): boolean =>
  query.type !== null ||
  query.insurer !== null ||
  query.q !== '' ||
  (query.estado ?? null) !== null ||
  (query.line ?? null) !== null ||
  hasOpps(query);

/** True when the list is narrowed to sales opportunities. */
export const hasOpps = (query: ListQuery): boolean => (query.opps?.length ?? 0) > 0;

/** The list page (/clientes, or an admin's "ver como") with this list state, plus the open client. */
export function listHref(
  query: ListQuery,
  {
    cliente,
    tab,
    path = '/clientes',
  }: { cliente?: string; tab?: Tab | undefined; path?: string | undefined } = {},
): string {
  const entries: readonly [string, string | null | undefined][] = [
    ['tipo', query.type],
    ['aseguradora', query.insurer],
    ['q', query.q === '' ? null : query.q],
    ['atender', query.attention],
    ['estado', query.estado],
    ['ramo', query.line],
    ['vista', query.view],
    ['oportunidad', hasOpps(query) ? query.opps?.join(',') : null],
    ['cliente', cliente],
    ['tab', tab === 'datos' && panelTab(query, undefined) === 'datos' ? null : tab],
  ];
  const params = new URLSearchParams();
  for (const [key, value] of entries) {
    if (value !== null && value !== undefined) params.set(key, value);
  }
  const s = params.toString();
  return s === '' ? path : `${path}?${s}`;
}

/** The client panel's tabs, also kept in the URL (?tab=). `cotizacion` is the Pólizas tab id. */
export type Tab = 'datos' | 'cotizacion' | 'whatsapp';
export function parseTab(value: string | string[] | undefined): Tab {
  const raw = first(value);
  if (raw === 'polizas' || raw === 'cotizacion') return 'cotizacion';
  if (raw === 'whatsapp') return raw;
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
  const clean = normalizeSearch(q);
  return clean === '' ? null : `%${clean}%`;
}

/** The "Por atender" tab: no other filter, every reason. */
export const ATTENTION_QUERY: ListQuery = {
  type: null,
  insurer: null,
  q: '',
  attention: 'todas',
};

/** Use the explicit tab from the URL or the default for the current list. */
export const panelTab = (query: ListQuery, raw: string | string[] | undefined): Tab =>
  raw === undefined && (query.attention !== null || query.view === 'polizas')
    ? 'cotizacion'
    : parseTab(raw);
