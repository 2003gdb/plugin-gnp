import type { Attention } from '@/lib/crm/attention';
import type { ClientPage, ClientRow } from '@/lib/crm/clients-data';
import type { Reason } from '@/lib/crm/attention-reasons';
import { ATTENTION_QUERY, listHref, type ListQuery } from '@/lib/crm/list-query';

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
    (query.insurer === null || row.insurers.includes(query.insurer))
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
    if (query.type === null && query.insurer === null) return undefined;
    const broader = get({ ...query, type: null, insurer: null });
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
          if (page.attention?.addedProspects === true) {
            pages.clear();
            pending.clear();
          }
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
