'use client';

// Collapsible milestone section header + item list (or calm single-line win card for Hito 1).
import type { JSX, ReactNode } from 'react';
import { AttentionInfo } from './attention-info';

export function AttentionGroup(props: {
  readonly title: string;
  readonly description: string;
  readonly count: number;
  readonly open: boolean;
  readonly isFirst?: boolean;
  readonly accent?: 'blue' | undefined;
  readonly onToggle: () => void;
  readonly children: ReactNode;
}): JSX.Element {
  const isBlue = props.accent === 'blue';
  return (
    <section>
      <div
        className={`flex items-center border-y px-5 ${
          isBlue ? 'border-sky-200/70 bg-sky-50/70' : 'border-neutral-200/70 bg-neutral-50'
        } ${props.isFirst === true ? 'border-t-0' : ''}`}
      >
        <button
          type="button"
          aria-expanded={props.open}
          onClick={props.onToggle}
          className={`flex flex-1 cursor-pointer items-center gap-2 py-[7px] text-left ${
            isBlue ? 'hover:text-sky-800' : 'hover:text-neutral-700'
          }`}
        >
          <span
            aria-hidden
            className={`inline-block w-2.5 text-[10px] transition-transform duration-150 ${
              isBlue ? 'text-sky-500' : 'text-neutral-400'
            } ${props.open ? 'rotate-0' : '-rotate-90'}`}
          >
            ▾
          </span>
          {isBlue ? (
            <span aria-hidden className="h-2 w-2 shrink-0 rounded-full bg-sky-500" />
          ) : null}
          <span
            className={`text-[12.5px] font-semibold ${isBlue ? 'text-sky-900' : 'text-neutral-900'}`}
          >
            {props.title}
          </span>
          <span
            className={`text-xs tabular-nums ${isBlue ? 'text-sky-700/80' : 'text-neutral-400'}`}
          >
            {props.count}
          </span>
        </button>
        <AttentionInfo label={`Información sobre ${props.title}`} text={props.description} />
      </div>
      {props.open ? props.children : null}
    </section>
  );
}

/** Calm single-line celebration card shown when Hito 1 (Urgentes) reaches 0 pending items. */
export function UrgentWinCard({ nextCount }: { readonly nextCount: number }): JSX.Element {
  const subtitle = nextCount > 0 ? `${String(nextCount)} en próximos días` : 'todo listo';
  return (
    <div className="flex items-center justify-center gap-2.5 px-5 py-5">
      <span
        aria-hidden
        className="inline-flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-600"
      >
        <svg
          width={14}
          height={14}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={2.5}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M20 6 9 17l-5-5" />
        </svg>
      </span>
      <span className="text-[13.5px] font-medium text-neutral-900">
        Urgentes al día{' '}
        <span className="text-[12.5px] font-normal text-neutral-500">· {subtitle}</span>
      </span>
    </div>
  );
}
