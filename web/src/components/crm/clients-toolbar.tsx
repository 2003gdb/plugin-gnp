'use client';

// Above the clients table: tabs by client type, the insurer filter and a search that updates
// as you type.
import { FilterLink, useFilterNavigation } from './filter-navigation';
import { useEffect, useRef, useState } from 'react';
import type { JSX, ReactNode } from 'react';
import { ATTENTION_QUERY, listHref } from '@/lib/crm/list-query';
import type { ListQuery } from '@/lib/crm/list-query';
import { CLIENT_TYPES } from '@/types';

const SEARCH_DELAY = 200;
const TABS = [
  { value: null, label: 'Todos' },
  ...CLIENT_TYPES.map((t) => ({ ...t, label: plural(t.label) })),
];

function plural(label: string): string {
  return label === 'Antiguo cliente' ? 'Antiguos' : `${label}s`;
}

const tabClass = (active: boolean): string =>
  `-mb-px flex shrink-0 items-center gap-1.5 border-b-2 py-3 text-[14px] transition-colors ${
    active
      ? 'border-neutral-900 font-medium text-neutral-900'
      : 'border-transparent text-neutral-500 hover:text-neutral-800'
  }`;

/**
 * `path`: the list page, /clientes by default (an admin's "ver como" passes its own). `waiting`: how many
 * bot conversations need the agent ("Por atender").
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
  return (
    <nav aria-label="Relación comercial" className="flex gap-5 overflow-x-auto">
      <FilterLink
        href={listHref(ATTENTION_QUERY, { path })}
        aria-current={attention ? 'page' : undefined}
        className={tabClass(attention)}
      >
        Por atender
        {waiting > 0 ? (
          <span className="rounded-full bg-red-500 px-1.5 text-[11px] font-medium text-white tabular-nums">
            {waiting}
          </span>
        ) : null}
      </FilterLink>
      {TABS.map((t) => {
        const active = !attention && query.type === t.value;
        return (
          <FilterLink
            key={t.label}
            href={listHref({ ...query, type: t.value, attention: null }, { path })}
            aria-current={active ? 'page' : undefined}
            className={tabClass(active)}
          >
            {t.label}
          </FilterLink>
        );
      })}
    </nav>
  );
}

/** `insurers`: the insurers among the agent's clients (GNP, Quálitas, any other), from the data. */
export function FilterBar({
  query,
  insurers,
  path,
}: {
  query: ListQuery;
  insurers: readonly string[];
  path?: string;
}): JSX.Element {
  return (
    <div className="flex items-center gap-2 border-b border-neutral-200/80 px-5 py-2">
      {insurers.length > 0 ? <FiltersMenu query={query} insurers={insurers} path={path} /> : null}
      {query.insurer !== null ? (
        <Chip href={listHref({ ...query, insurer: null }, { path })}>
          Aseguradora: {query.insurer}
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

function MenuItem({
  href,
  active,
  onPick,
  children,
}: {
  href: string;
  active: boolean;
  onPick: () => void;
  children: ReactNode;
}): JSX.Element {
  return (
    <FilterLink
      href={href}
      onClick={onPick}
      className="flex items-center justify-between rounded-lg px-2.5 py-1.5 text-[13px] text-neutral-700 hover:bg-neutral-100"
    >
      {children}
      {active ? <span aria-hidden>✓</span> : null}
    </FilterLink>
  );
}

function FilterIcon(): JSX.Element {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden
    >
      <path d="M4 6h16M7 12h10M10 18h4" strokeLinecap="round" />
    </svg>
  );
}

function FiltersMenu({
  query,
  insurers,
  path,
}: {
  query: ListQuery;
  insurers: readonly string[];
  path: string | undefined;
}): JSX.Element {
  const ref = useRef<HTMLDetailsElement>(null);
  const close = (): void => {
    ref.current?.removeAttribute('open');
  };
  return (
    <details ref={ref} className="group relative">
      <summary className="press flex cursor-pointer list-none items-center gap-1.5 rounded-md px-2 py-1.5 text-[13px] font-medium text-neutral-700 hover:bg-neutral-100 [&::-webkit-details-marker]:hidden">
        <FilterIcon />
        Filtros
      </summary>
      <div className="absolute left-0 z-30 mt-1 w-52 rounded-xl border border-neutral-200/80 bg-white/95 p-1 shadow-lg shadow-neutral-900/5 backdrop-blur-xl">
        <p className="label-caps px-2.5 pt-1.5 pb-1 font-medium text-neutral-400">Aseguradora</p>
        {insurers.map((name) => (
          <MenuItem
            key={name}
            href={listHref({ ...query, insurer: query.insurer === name ? null : name }, { path })}
            active={query.insurer === name}
            onPick={close}
          >
            {name}
          </MenuItem>
        ))}
      </div>
    </details>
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
        placeholder="Buscar por nombre, teléfono, RFC, serie, placas o póliza"
        onChange={(e) => {
          setValue(e.target.value);
        }}
        className="min-w-0 flex-1 bg-transparent text-[13px] text-neutral-900 outline-none placeholder:text-neutral-400"
      />
    </label>
  );
}
