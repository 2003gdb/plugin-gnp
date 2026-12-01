'use client';

// Above the clients table: tabs by client type, the stage filter and a search that updates as you type.
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useTransition } from 'react';
import type { JSX } from 'react';
import { listHref } from '@/lib/crm/list-query';
import type { ListQuery } from '@/lib/crm/list-query';
import { CLIENT_TYPES, STAGES } from '@/types';

const SEARCH_DELAY = 200;
const TABS = [
  { value: null, label: 'Todos' },
  ...CLIENT_TYPES.map((t) => ({ ...t, label: plural(t.label) })),
];

function plural(label: string): string {
  return label === 'Antiguo cliente' ? 'Antiguos' : `${label}s`;
}

export function TypeTabs({ query }: { query: ListQuery }): JSX.Element {
  return (
    <nav aria-label="Relación comercial" className="flex gap-5 overflow-x-auto">
      {TABS.map((t) => {
        const active = query.type === t.value;
        return (
          <Link
            key={t.label}
            href={listHref({ ...query, type: t.value })}
            aria-current={active ? 'page' : undefined}
            className={`-mb-px shrink-0 border-b-2 py-3 text-[14px] transition-colors ${
              active
                ? 'border-neutral-900 font-medium text-neutral-900'
                : 'border-transparent text-neutral-500 hover:text-neutral-800'
            }`}
          >
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}

export function FilterBar({ query }: { query: ListQuery }): JSX.Element {
  const stageLabel = STAGES.find((s) => s.value === query.stage)?.label;
  return (
    <div className="flex items-center gap-2 border-b border-neutral-200/80 px-5 py-2">
      <StageMenu query={query} />
      {stageLabel !== undefined ? (
        <Link
          href={listHref({ ...query, stage: null })}
          className="press flex items-center gap-1 rounded-md bg-neutral-100 px-2 py-1 text-xs font-medium text-neutral-700 hover:bg-neutral-200/70"
        >
          Etapa anterior: {stageLabel}
          <span aria-label="Quitar filtro">✕</span>
        </Link>
      ) : null}
      <Search query={query} />
    </div>
  );
}

function StageMenu({ query }: { query: ListQuery }): JSX.Element {
  const ref = useRef<HTMLDetailsElement>(null);
  return (
    <details ref={ref} className="group relative">
      <summary className="press flex cursor-pointer list-none items-center gap-1.5 rounded-md px-2 py-1.5 text-[13px] font-medium text-neutral-700 hover:bg-neutral-100 [&::-webkit-details-marker]:hidden">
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
        Filtros
      </summary>
      <div className="absolute left-0 z-30 mt-1 w-52 rounded-xl border border-neutral-200/80 bg-white/95 p-1 shadow-lg shadow-neutral-900/5 backdrop-blur-xl">
        <p className="label-caps px-2.5 pt-1.5 pb-1 font-medium text-neutral-400">Etapa anterior</p>
        {STAGES.map((s) => (
          <Link
            key={s.value}
            href={listHref({ ...query, stage: query.stage === s.value ? null : s.value })}
            onClick={() => ref.current?.removeAttribute('open')}
            className="flex items-center justify-between rounded-lg px-2.5 py-1.5 text-[13px] text-neutral-700 hover:bg-neutral-100"
          >
            {s.label}
            {query.stage === s.value ? <span aria-hidden>✓</span> : null}
          </Link>
        ))}
      </div>
    </details>
  );
}

function Search({ query }: { query: ListQuery }): JSX.Element {
  const router = useRouter();
  const [value, setValue] = useState(query.q);
  // In a transition the current list stays on screen until the new one is ready: no flash.
  const [searching, startSearch] = useTransition();
  const latest = useRef(query);
  useEffect(() => {
    latest.current = query;
  });

  useEffect(() => {
    if (value.trim() === latest.current.q) return;
    const timer = setTimeout(() => {
      startSearch(() => {
        router.replace(listHref({ ...latest.current, q: value.trim() }), { scroll: false });
      });
    }, SEARCH_DELAY);
    return () => {
      clearTimeout(timer);
    };
  }, [value, router]);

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
      {searching ? (
        <span
          role="status"
          aria-label="Buscando"
          className="h-3 w-3 animate-spin rounded-full border-[1.5px] border-neutral-300 border-t-neutral-600"
        />
      ) : null}
    </label>
  );
}
