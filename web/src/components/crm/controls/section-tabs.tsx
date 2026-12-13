'use client';

// A panel split into tabs: a quiet segmented control (so it reads as a level below the drawer's own
// underlined tabs) and the active panel below. One tab is always open.
import { useId, useState, type JSX, type KeyboardEvent, type ReactNode } from 'react';

export interface SectionTab<T extends string> {
  readonly id: T;
  readonly label: string;
  readonly Icon?: (() => JSX.Element) | undefined;
}

export function SectionTabs<T extends string>({
  label,
  tabs,
  children,
}: {
  label: string;
  tabs: readonly SectionTab<T>[];
  children: (active: T) => ReactNode;
}): JSX.Element {
  const prefix = useId();
  const [active, setActive] = useState<T | undefined>(undefined);
  const current = active ?? tabs[0]?.id;
  if (current === undefined) return <></>;
  const move = (event: KeyboardEvent<HTMLButtonElement>, index: number): void => {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    const next = tabs[(index + step + tabs.length) % tabs.length];
    if (step === 0 || next === undefined) return;
    event.preventDefault();
    setActive(next.id);
    document.getElementById(`${prefix}-tab-${next.id}`)?.focus();
  };
  return (
    <div>
      <div
        role="tablist"
        aria-label={label}
        className="mb-4 flex w-fit max-w-full gap-0.5 overflow-x-auto overflow-y-hidden rounded-lg bg-neutral-100 p-0.5"
      >
        {tabs.map((tab, index) => {
          const selected = tab.id === current;
          return (
            <button
              key={tab.id}
              id={`${prefix}-tab-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls={`${prefix}-panel-${tab.id}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => {
                setActive(tab.id);
              }}
              onKeyDown={(event) => {
                move(event, index);
              }}
              className={`inline-flex min-h-8 shrink-0 items-center gap-1.5 rounded-md px-3 py-1.5 text-[13px] whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 ${
                selected
                  ? 'bg-white font-semibold text-neutral-900 shadow-sm ring-1 ring-neutral-200/70'
                  : 'font-medium text-neutral-600 hover:text-neutral-900'
              }`}
            >
              {tab.Icon === undefined ? null : (
                <span
                  aria-hidden
                  className={`[&>svg]:size-3.5 ${selected ? 'text-neutral-700' : 'text-neutral-400'}`}
                >
                  <tab.Icon />
                </span>
              )}
              {tab.label}
            </button>
          );
        })}
      </div>
      <div
        role="tabpanel"
        id={`${prefix}-panel-${current}`}
        aria-labelledby={`${prefix}-tab-${current}`}
      >
        {children(current)}
      </div>
    </div>
  );
}
