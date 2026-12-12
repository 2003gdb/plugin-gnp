'use client';

import { useId, type JSX, type ReactNode } from 'react';

export function AttentionInfo({
  label,
  text,
  align,
  children,
}: {
  label: string;
  text: string;
  align?: 'center' | 'left' | 'right' | undefined;
  children?: ReactNode;
}): JSX.Element {
  const id = useId();
  const resolvedAlign = align ?? (children === undefined ? 'right' : 'center');
  const alignClass =
    resolvedAlign === 'left'
      ? 'left-0'
      : resolvedAlign === 'right'
        ? 'right-0'
        : 'left-1/2 -translate-x-1/2';
  return (
    <span className="group/info relative inline-flex shrink-0">
      <button
        type="button"
        aria-label={label}
        aria-describedby={id}
        className={`inline-flex cursor-help items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 ${
          children === undefined
            ? 'text-neutral-400 hover:text-neutral-600 focus-visible:text-neutral-600'
            : ''
        }`}
        onClick={(event) => {
          event.currentTarget.focus();
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape') event.currentTarget.blur();
        }}
      >
        {children ?? (
          <svg
            width="16"
            height="16"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            aria-hidden="true"
          >
            <circle cx="8" cy="8" r="6" />
            <path d="M8 7.5v3.5M8 5v.5" strokeLinecap="round" />
          </svg>
        )}
      </button>
      <span
        id={id}
        role="tooltip"
        className={`invisible absolute bottom-full z-30 w-44 pb-1.5 group-hover/info:visible group-focus-within/info:visible sm:w-56 ${alignClass}`}
      >
        <span className="block rounded-md bg-neutral-900 px-2.5 py-2 text-left text-xs leading-snug font-normal text-white shadow-md">
          {text}
        </span>
      </span>
    </span>
  );
}
