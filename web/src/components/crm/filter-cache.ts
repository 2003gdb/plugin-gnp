import type { Attention } from '@/lib/crm/attention';
import type { ClientPage, ClientRow } from '@/lib/crm/client-types';
import type { Reason } from '@/lib/crm/attention-reasons';
import { ATTENTION_QUERY, hasOpps, listHref, type ListQuery } from '@/lib/crm/list-query';
import { filterPolicyRows } from '@/lib/crm/policies-list';

export interface FilterPage extends ClientPage {
  attention?: Omit<Attention, 'rows'> | undefined;
}

const FRESH_MS = 60_000;
const MAX_PAGES = 24;

export interface FilterCache {
  peek: (query: ListQuery, partial?: boolean) => FilterPage | undefined;
  load: (query: ListQuery, offset?: number) => Promise<FilterPage>;
  clear: () => void;
}

const keyFor = (query: ListQuery, offset: number): string =>
  JSON.stringify([listHref(query), offset]);

function matchesFilters(row: ClientRow, query: ListQuery): boolean {
  return (
    (query.type === null || row.client_type === query.type) &&
    (query.insurer === null || row.insurers.includes(query.insurer)) &&
    (query.line == null || (row.lines ?? []).includes(query.line))
  );
}

function forReason(all: FilterPage | undefined, reason: Reason): FilterPage | undefined {
  const details = all?.attention;
  if (all === undefined || details?.byReason === undefined) return undefined;
  const entries = details.byReason[reason] ?? [];
  const byId = new Map(all.rows.map((row) => [row.id, row]));
  return {
    rows: entries.flatMap(({ id }) => byId.get(id) ?? []),
    more: false,
    attention: {
      counts: details.counts,
      info: Object.fromEntries(entries.map(({ id, since }) => [id, { reason, since }])),
    },
  };
}

/** The Pólizas tab with the same search and no other filter: it holds every policy of that search. */
const policiesBase = (query: ListQuery): ListQuery => ({
  ...query,
  type: null,
  insurer: null,
  line: null,
  estado: null,
});

function forPolicies(base: FilterPage | undefined, query: ListQuery): FilterPage | undefined {
  if (base?.policies === undefined) return undefined;
  return { rows: [], more: false, policies: filterPolicyRows(base.policies, query) };
}

function filteredPrefix(
  broader: FilterPage | undefined,
  query: ListQuery,
  partial: boolean,
): FilterPage | undefined {
  if (broader === undefined || (broader.more && !partial)) return undefined;
  const rows = broader.rows.filter((row) => matchesFilters(row, query));
  // All filters share the same stable order. Matching rows from page one are the exact
  // prefix of this filter, so infinite scroll can resume at rows.length.
  if (broader.more && rows.length === 0) return undefined;
  return { rows, more: broader.more };
}

/** Only list summaries, in the mounted agent's tab. Additional pages use the same bounded cache. */
export function createFilterCache(
  initial: { query: ListQuery; page: FilterPage },
  fetchPage: (query: ListQuery, offset: number) => Promise<FilterPage>,
  now: () => number = Date.now,
): FilterCache {
  const pages = new Map([[keyFor(initial.query, 0), { page: initial.page, time: now() }]]);
  const pending = new Map<string, Promise<FilterPage>>();

  function get(query: ListQuery, offset = 0): FilterPage | undefined {
    const hit = pages.get(keyFor(query, offset));
    return hit !== undefined && now() - hit.time < FRESH_MS ? hit.page : undefined;
  }

  function peek(query: ListQuery, partial = false): FilterPage | undefined {
    const hit = get(query);
    if (hit !== undefined || query.attention === 'todas') return hit;
    if (query.attention !== null) return forReason(get(ATTENTION_QUERY), query.attention);
    // Opportunities are worked out on the server: no broader page holds them.
    if (hasOpps(query)) return undefined;
    if (query.view === 'polizas') return forPolicies(get(policiesBase(query)), query);
    return fromBroaderClients(query, partial);
  }

  /** A client filter shown at once from the unfiltered list already loaded, when that is exact. */
  function fromBroaderClients(query: ListQuery, partial: boolean): FilterPage | undefined {
    if ((query.estado ?? null) !== null) return undefined;
    if (query.type === null && query.insurer === null && query.line == null) return undefined;
    const broader = get({ ...query, type: null, insurer: null, line: null });
    return filteredPrefix(broader, query, partial);
  }

  function load(query: ListQuery, offset = 0): Promise<FilterPage> {
    const key = keyFor(query, offset);
    const hit = offset === 0 ? peek(query) : get(query, offset);
    if (hit !== undefined) return Promise.resolve(hit);
    const running = pending.get(key);
    if (running !== undefined) return running;
    const request = fetchPage(query, offset)
      .then((page) => {
        if (pending.get(key) === request) {
          pages.delete(key);
          pages.set(key, { page, time: now() });
          const oldest = pages.keys().next();
          if (pages.size > MAX_PAGES && oldest.done !== true) pages.delete(oldest.value);
        }
        return page;
      })
      .finally(() => {
        if (pending.get(key) === request) pending.delete(key);
      });
    pending.set(key, request);
    return request;
  }

  return {
    peek,
    load,
    clear() {
      pages.clear();
      pending.clear();
    },
  };
}
