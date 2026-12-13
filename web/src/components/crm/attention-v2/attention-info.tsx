'use client';

import type { JSX, ReactNode } from 'react';
import { InfoTooltip } from '../info-tooltip';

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
  return (
    <InfoTooltip align={align ?? (children === undefined ? 'right' : 'center')} content={text}>
      {(id) => (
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
      )}
    </InfoTooltip>
  );
}
