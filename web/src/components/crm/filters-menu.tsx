'use client';

// The "Filtros" menu above the clients and policies tables: sales opportunities, estado (Pólizas only),
// insurer, ramo and stage. Each choice is a link, so the filter lives in the URL.
import { useEffect, useRef } from 'react';
import type { JSX, ReactNode } from 'react';
import { listHref } from '@/lib/crm/list-query';
import type { ListQuery } from '@/lib/crm/list-query';
import type { PortfolioState } from '@/lib/crm/carrier-status';
import { OPPORTUNITIES, type Opportunity } from '@/lib/crm/opportunities';
import { CLIENT_TYPES, LINES } from '@/types';
import { FilterLink } from './filter-navigation';
import { InsurerMark } from './insurer-badge';
import { LineIcon } from './line-badge';

export const PORTFOLIO_FILTERS: readonly {
  readonly value: PortfolioState;
  readonly label: string;
}[] = [
  { value: 'por_renovar', label: 'Por renovar' },
  { value: 'cancelada', label: 'Canceladas' },
  { value: 'bien', label: 'Bien' },
  { value: 'sin_datos', label: 'Sin datos' },
];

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

function PortfolioFilters({
  query,
  path,
  onPick,
}: {
  query: ListQuery;
  path: string | undefined;
  onPick: () => void;
}): JSX.Element {
  return (
    <>
      <p className="label-caps px-2.5 pt-1.5 pb-1 font-medium text-neutral-500">
        Estado de cartera
      </p>
      {PORTFOLIO_FILTERS.map(({ value, label }) => (
        <MenuItem
          key={value}
          href={listHref({ ...query, estado: query.estado === value ? null : value }, { path })}
          active={query.estado === value}
          onPick={onPick}
        >
          {label}
        </MenuItem>
      ))}
    </>
  );
}

/** The opportunities with clients (owner: hidden until there is data), plus any already picked. */
function OpportunityFilters({
  query,
  available,
  path,
}: {
  query: ListQuery;
  available: readonly Opportunity[];
  path: string | undefined;
}): JSX.Element | null {
  const picked = query.opps ?? [];
  const shown = OPPORTUNITIES.filter(
    ({ value }) => available.includes(value) || picked.includes(value),
  );
  if (shown.length === 0) return null;
  const toggle = (value: Opportunity): Opportunity[] =>
    picked.includes(value) ? picked.filter((o) => o !== value) : [...picked, value];
  return (
    <>
      <p className="label-caps px-2.5 pt-1.5 pb-1 font-medium text-neutral-500">Oportunidades</p>
      {shown.map(({ value, label }) => (
        // Several at once: picking one keeps the menu open.
        <MenuItem
          key={value}
          href={listHref({ ...query, opps: toggle(value) }, { path })}
          active={picked.includes(value)}
          onPick={() => undefined}
        >
          {label}
        </MenuItem>
      ))}
    </>
  );
}

function InsurerFilters({
  query,
  insurers,
  path,
  onPick,
}: {
  query: ListQuery;
  insurers: readonly string[];
  path: string | undefined;
  onPick: () => void;
}): JSX.Element | null {
  if (insurers.length === 0) return null;
  return (
    <>
      <p className="label-caps px-2.5 pt-1.5 pb-1 font-medium text-neutral-400">Aseguradora</p>
      {insurers.map((name) => (
        <MenuItem
          key={name}
          href={listHref({ ...query, insurer: query.insurer === name ? null : name }, { path })}
          active={query.insurer === name}
          onPick={onPick}
        >
          <span className="flex items-center gap-2">
            <InsurerMark name={name} size={16} />
            {name}
          </span>
        </MenuItem>
      ))}
    </>
  );
}

function LineFilters({
  query,
  path,
  onPick,
}: {
  query: ListQuery;
  path: string | undefined;
  onPick: () => void;
}): JSX.Element {
  return (
    <>
      <p className="label-caps px-2.5 pt-2 pb-1 font-medium text-neutral-400">Ramo</p>
      {LINES.map(({ value, label }) => (
        <MenuItem
          key={value}
          href={listHref({ ...query, line: query.line === value ? null : value }, { path })}
          active={query.line === value}
          onPick={onPick}
        >
          <span className="flex items-center gap-2">
            <LineIcon line={value} size={16} />
            {label}
          </span>
        </MenuItem>
      ))}
    </>
  );
}

export function FiltersMenu({
  query,
  insurers,
  opportunities,
  path,
}: {
  query: ListQuery;
  insurers: readonly string[];
  opportunities: readonly Opportunity[];
  path: string | undefined;
}): JSX.Element {
  const ref = useRef<HTMLDetailsElement>(null);
  const close = (): void => {
    ref.current?.removeAttribute('open');
  };
  // Opportunities keep the menu open for several picks: a click outside closes it.
  useEffect(() => {
    const onPointer = (e: PointerEvent): void => {
      const menu = ref.current;
      if (menu?.open === true && e.target instanceof Node && !menu.contains(e.target))
        menu.removeAttribute('open');
    };
    document.addEventListener('pointerdown', onPointer);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
    };
  }, []);
  return (
    <details ref={ref} className="group relative">
      <summary className="press flex cursor-pointer list-none items-center gap-1.5 rounded-md px-2 py-1.5 text-[13px] font-medium text-neutral-700 hover:bg-neutral-100 [&::-webkit-details-marker]:hidden">
        <FilterIcon />
        Filtros
      </summary>
      <div className="absolute left-0 z-30 mt-1 w-52 rounded-xl border border-neutral-200/80 bg-white/95 p-1 shadow-lg shadow-neutral-900/5 backdrop-blur-xl">
        <OpportunityFilters query={query} available={opportunities} path={path} />
        {query.view === 'polizas' ? (
          <PortfolioFilters query={query} path={path} onPick={close} />
        ) : null}
        <InsurerFilters query={query} insurers={insurers} path={path} onPick={close} />
        <LineFilters query={query} path={path} onPick={close} />
        <p className="label-caps px-2.5 pt-2 pb-1 font-medium text-neutral-400">Etapa</p>
        {CLIENT_TYPES.map((t) => (
          <MenuItem
            key={t.value}
            href={listHref({ ...query, type: query.type === t.value ? null : t.value }, { path })}
            active={query.type === t.value}
            onPick={close}
          >
            {t.label}
          </MenuItem>
        ))}
      </div>
    </details>
  );
}
