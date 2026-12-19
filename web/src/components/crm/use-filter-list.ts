'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { Attention } from '@/lib/crm/attention';
import { listHref, parseListQuery, panelTab, type ListQuery, type Tab } from '@/lib/crm/list-query';
import { createFilterCache, type FilterCache, type FilterPage } from './filter-cache';
import { loadPage, loadListMetadata } from './client-cache';
import type { Navigation } from './filter-navigation';
import type { Opportunity } from '@/lib/crm/opportunities';

interface Selection {
  query: ListQuery;
  page: FilterPage | undefined;
  id: string | null;
  tab: Tab;
  error?: boolean;
  fromServer?: boolean;
  /** The last list that was shown, kept on screen while this one loads. */
  previous?: Selection | undefined;
}

function readQuery(url: URL): ListQuery {
  return parseListQuery(Object.fromEntries(url.searchParams));
}

interface Filters extends Navigation {
  selection: Selection;
  insurers: string[];
  opportunities: Opportunity[];
  invalidate: () => void;
  counts: Attention['counts'];
  cache: FilterCache;
  retry: () => void;
}

interface FilterOptions {
  initial: Selection & { page: FilterPage };
  counts: Attention['counts'];
  insurers: string[];
  opportunities: Opportunity[];
  api: string;
}

export function useFilterList({
  initial,
  counts: initialCounts,
  insurers,
  opportunities,
  api,
}: FilterOptions): Filters {
  const [cache] = useState(() =>
    createFilterCache(initial, (query, offset) =>
      loadPage(new URLSearchParams(listHref(query).split('?')[1]), offset, api),
    ),
  );
  const { counts, setCounts, options, opps, refreshMetadata, markChanged } = useFilterMetadata(
    initialCounts,
    { insurers, opportunities },
    api,
  );
  const { selection, select } = useSelection(initial, cache, { setCounts, refreshMetadata });
  const navigation = useNavigation(select, cache);
  useWarmFilters(cache, insurers);
  return {
    selection,
    counts,
    insurers: options,
    opportunities: opps,
    invalidate: () => {
      cache.clear();
      markChanged();
    },
    cache,
    ...navigation,
    retry: () => {
      select(new URL(window.location.href), true);
    },
  };
}

function useSelection(
  initial: Selection,
  cache: FilterCache,
  {
    setCounts,
    refreshMetadata,
  }: {
    setCounts: (value: Attention['counts']) => void;
    refreshMetadata: () => void;
  },
) {
  const [selection, setSelection] = useState(initial);
  const current = useRef(listHref(initial.query));
  const revision = useRef(0);

  const select = useCallback(
    (url: URL, force = false): void => {
      const query = readQuery(url);
      const key = listHref(query);
      if (current.current === key && !force) return;
      refreshMetadata();
      current.current = key;
      const token = ++revision.current;
      const page = cache.peek(query, true);
      const next = {
        query,
        id: url.searchParams.get('cliente'),
        tab: panelTab(query, url.searchParams.get('tab') ?? undefined),
      };
      setSelection((shown) => ({
        ...next,
        page,
        previous:
          page !== undefined
            ? undefined
            : shown.page !== undefined
              ? { ...shown, previous: undefined }
              : shown.previous,
      }));
      if (page !== undefined) {
        if (page.attention !== undefined) setCounts(page.attention.counts);
        return;
      }
      void cache
        .load(query)
        .then((result) => {
          if (revision.current !== token) return;
          setSelection({ ...next, page: result });
          if (result.attention !== undefined) setCounts(result.attention.counts);
        })
        .catch(() => {
          if (revision.current === token) setSelection({ ...next, page: undefined, error: true });
        });
    },
    [cache, refreshMetadata, setCounts],
  );

  return { selection, select };
}

function useFilterMetadata(
  initialCounts: Attention['counts'],
  { insurers, opportunities }: { insurers: string[]; opportunities: Opportunity[] },
  api: string,
) {
  const [counts, setCounts] = useState(initialCounts);
  const [options, setOptions] = useState(insurers);
  const [opps, setOpps] = useState(opportunities);
  const metaReadAt = useRef(0);
  useEffect(() => {
    metaReadAt.current = Date.now();
  }, []);
  const refreshMetadata = useCallback(() => {
    const now = Date.now();
    if (now - metaReadAt.current < 60_000) return;
    metaReadAt.current = now;
    void loadListMetadata(api)
      .then((meta) => {
        if (metaReadAt.current !== now) return;
        setCounts(meta.counts);
        setOptions(meta.insurers);
        setOpps(meta.opportunities);
      })
      .catch(() => undefined);
  }, [api]);
  return {
    counts,
    setCounts,
    options,
    opps,
    refreshMetadata,
    markChanged: () => {
      metaReadAt.current = 0;
    },
  };
}

function useNavigation(select: (url: URL) => void, cache: FilterCache): Navigation {
  const visit = useCallback(
    (href: string, replace = false): void => {
      const url = new URL(href, window.location.href);
      if (url.href !== window.location.href) {
        if (replace) window.history.replaceState(null, '', href);
        else window.history.pushState(null, '', href);
      }
      select(url);
    },
    [select],
  );

  const warm = useCallback(
    (href: string): void => {
      const query = readQuery(new URL(href, window.location.href));
      // Opening the attention queue can import new prospects. Only a visit may do that.
      if (query.attention === null) void cache.load(query).catch(() => undefined);
    },
    [cache],
  );

  useEffect(() => {
    const pop = (): void => {
      select(new URL(window.location.href));
    };
    window.addEventListener('popstate', pop);
    return () => {
      window.removeEventListener('popstate', pop);
    };
  }, [select]);

  return { visit, warm };
}

function useWarmFilters(cache: FilterCache, insurers: string[]): void {
  useEffect(() => {
    // Warm only the first page of common filters, one request at a time.
    const { navigator } = window;
    const connection = 'connection' in navigator ? navigator.connection : null;
    if (
      typeof connection === 'object' &&
      connection !== null &&
      'saveData' in connection &&
      connection.saveData === true
    )
      return;
    let stopped = false;
    const base = parseListQuery({});
    const targets = [
      base,
      // The Pólizas tab loads every policy once; its filters then narrow it in the browser.
      { ...base, view: 'polizas' as const },
      ...insurers.slice(0, 2).map((insurer) => ({ ...base, insurer })),
    ];
    async function run(): Promise<void> {
      for (const target of targets) {
        if (stopped || document.visibilityState === 'hidden') return;
        try {
          await cache.load(target);
        } catch {
          return;
        }
      }
    }
    const timer = window.setTimeout(() => {
      void run();
    }, 150);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
  }, [cache, insurers]);
}
