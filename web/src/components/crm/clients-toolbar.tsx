'use client';

// Above the clients table: tabs by client type, the insurer and ramo filters and a search that updates
// as you type.
import { FilterLink, useFilterNavigation } from './filter-navigation';
import { useEffect, useState } from 'react';
import type { JSX, ReactNode } from 'react';
import { ATTENTION_QUERY, listHref } from '@/lib/crm/list-query';
import type { ListQuery } from '@/lib/crm/list-query';
import { CLIENT_TYPES, LINES } from '@/types';
import { OPPORTUNITIES, type Opportunity } from '@/lib/crm/opportunities';
import { FiltersMenu, PORTFOLIO_FILTERS } from './filters-menu';
import { PolicyIcon } from './icons';
import type { ClientType } from '@/types';

const SEARCH_DELAY = 200;

const typeLabel = (t: ClientType): string => CLIENT_TYPES.find((x) => x.value === t)?.label ?? t;

const tabClass = (active: boolean): string =>
  `-mb-px flex shrink-0 items-center gap-1.5 border-b-2 py-3 text-[14px] transition-[color,border-color] duration-150 ${
    active
      ? 'border-neutral-900 font-medium text-neutral-900'
      : 'border-transparent text-neutral-500 hover:text-neutral-800'
  }`;

/**
 * `path`: the list page, /clientes by default (an admin's "ver como" passes its own). `waiting`: how many
 * urgent items need the agent ("Por atender").
 */
export function TypeTabs({
  query,
  path,
  waiting,
}: {
  query: ListQuery;
  path?: string;
  waiting: number;
}): JSX.Element {
  const attention = query.attention !== null;
  const policies = !attention && query.view === 'polizas';
  return (
    <nav aria-label="Vistas de clientes" className="flex gap-5 overflow-x-auto">
      <FilterLink
        href={listHref(
          { ...query, attention: ATTENTION_QUERY.attention, view: null, estado: null },
          { path },
        )}
        aria-current={attention ? 'page' : undefined}
        className={tabClass(attention)}
      >
        <ViewIcon attention />
        Por atender
        {waiting > 0 ? (
          <span className="rounded-full bg-red-500 px-1.5 text-[11px] font-medium text-white tabular-nums">
            {waiting}
          </span>
        ) : null}
      </FilterLink>
      <FilterLink
        href={listHref({ ...query, attention: null, view: null, estado: null }, { path })}
        aria-current={attention || policies ? undefined : 'page'}
        className={tabClass(!attention && !policies)}
      >
        <ViewIcon />
        Clientes
      </FilterLink>
      <FilterLink
        href={listHref({ ...query, attention: null, view: 'polizas' }, { path })}
        aria-current={policies ? 'page' : undefined}
        className={tabClass(policies)}
      >
        <PolicyIcon />
        Pólizas
      </FilterLink>
    </nav>
  );
}

function ViewIcon({ attention = false }: { attention?: boolean }): JSX.Element {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {attention ? (
        <path d="M20 11a8 8 0 1 1-8-8m-3 8 3 3 8-8" />
      ) : (
        <path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01" />
      )}
    </svg>
  );
}

/**
 * `insurers`: the insurers among the agent's clients (GNP, Quálitas, any other), from the data.
 * `opportunities`: the sales opportunities some client has.
 */
export function FilterBar({
  query,
  insurers,
  opportunities,
  path,
}: {
  query: ListQuery;
  insurers: readonly string[];
  opportunities: readonly Opportunity[];
  path?: string;
}): JSX.Element {
  const opps = query.opps ?? [];
  return (
    <div className="flex items-center flex-wrap gap-2 border-b border-neutral-200/80 px-5 py-2">
      <FiltersMenu query={query} insurers={insurers} opportunities={opportunities} path={path} />
      {OPPORTUNITIES.filter(({ value }) => opps.includes(value)).map(({ value, label }) => (
        <Chip
          key={value}
          href={listHref({ ...query, opps: opps.filter((o) => o !== value) }, { path })}
        >
          {label}
        </Chip>
      ))}
      {query.insurer !== null ? (
        <Chip href={listHref({ ...query, insurer: null }, { path })}>
          Aseguradora: {query.insurer}
        </Chip>
      ) : null}
      {query.line != null ? (
        <Chip href={listHref({ ...query, line: null }, { path })}>
          Ramo: {LINES.find(({ value }) => value === query.line)?.label}
        </Chip>
      ) : null}
      {query.type !== null ? (
        <Chip href={listHref({ ...query, type: null }, { path })}>
          Etapa: {typeLabel(query.type)}
        </Chip>
      ) : null}
      {query.estado != null ? (
        <Chip href={listHref({ ...query, estado: null }, { path })}>
          {PORTFOLIO_FILTERS.find(({ value }) => value === query.estado)?.label}
        </Chip>
      ) : null}
      <Search query={query} path={path} />
    </div>
  );
}

function Chip({ href, children }: { href: string; children: ReactNode }): JSX.Element {
  return (
    <FilterLink
      href={href}
      className="press flex shrink-0 items-center gap-1 rounded-md bg-neutral-100 px-2 py-1 text-xs font-medium text-neutral-700 hover:bg-neutral-200/70"
    >
      {children}
      <span aria-label="Quitar filtro">✕</span>
    </FilterLink>
  );
}

function Search({ query, path }: { query: ListQuery; path: string | undefined }): JSX.Element {
  const { visit } = useFilterNavigation();
  const [value, setValue] = useState(query.q);
  const [previous, setPrevious] = useState(query.q);
  if (previous !== query.q) {
    setPrevious(query.q);
    setValue(query.q);
  }
  useEffect(() => {
    const normalized = value.trim().slice(0, 80);
    if (normalized === query.q) return;
    const timer = setTimeout(() => {
      visit(listHref({ ...query, q: normalized }, { path }), true);
    }, SEARCH_DELAY);
    return () => {
      clearTimeout(timer);
    };
  }, [value, query, path, visit]);

  return (
    <label className="flex min-w-0 flex-1 items-center gap-1.5 rounded-md px-2 py-1.5 text-neutral-400 focus-within:text-neutral-600">
      <svg
        width="14"
        height="14"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        aria-hidden
      >
        <circle cx="11" cy="11" r="7" />
        <path d="m20 20-3.5-3.5" strokeLinecap="round" />
      </svg>
      <span className="sr-only">Buscar</span>
      <input
        type="search"
        value={value}
        placeholder="Buscar nombre, teléfono, placas o póliza"
        onChange={(e) => {
          setValue(e.target.value);
        }}
        className="min-w-0 flex-1 bg-transparent text-[13px] text-neutral-900 outline-none placeholder:text-neutral-400"
      />
    </label>
  );
}
