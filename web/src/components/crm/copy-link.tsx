'use client';

import { useEffect, useState } from 'react';
import type { JSX } from 'react';
import { logger } from '@/platform/logger';

const CONFIRMATION_MS = 2000;
const ICON = {
  width: 20,
  height: 20,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
} as const;

const TONES = {
  neutral: 'rounded-xl bg-neutral-100 px-4 py-3 text-base hover:bg-neutral-200',
  /** The "put this here" box of the Facebook guide. */
  highlight:
    'rounded-lg border border-amber-400 bg-amber-50 px-3 py-2 text-sm font-medium text-amber-950 hover:bg-amber-100',
} as const;

/** A web address with a clipboard icon on the right: a tap anywhere on the row copies it. */
export function CopyLink({
  url,
  label = 'Copiar enlace',
  tone = 'neutral',
}: {
  url: string;
  /** What the button says to a screen reader, before the text it copies. */
  label?: string;
  tone?: keyof typeof TONES;
}): JSX.Element {
  const [isCopied, setIsCopied] = useState(false);

  useEffect(() => {
    if (!isCopied) return;
    const id = setTimeout(() => {
      setIsCopied(false);
    }, CONFIRMATION_MS);
    return () => {
      clearTimeout(id);
    };
  }, [isCopied]);

  function copy(): void {
    navigator.clipboard
      .writeText(url)
      .then(() => {
        setIsCopied(true);
      })
      .catch((error: unknown) => {
        logger.warn('copy_page_link_failed', { error });
      });
  }

  return (
    <button
      type="button"
      onClick={copy}
      aria-label={`${label} ${url}`}
      className={`flex w-full items-center justify-between gap-3 text-left ${TONES[tone]}`}
    >
      <span className="min-w-0 break-all">{url}</span>
      {isCopied ? (
        <svg {...ICON} className="shrink-0 text-green-700">
          <path d="M20 6 9 17l-5-5" />
        </svg>
      ) : (
        <svg {...ICON} className="shrink-0 text-neutral-500">
          <rect x="8" y="2" width="8" height="4" rx="1" />
          <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
        </svg>
      )}
      <span role="status" className="sr-only">
        {isCopied ? 'Enlace copiado' : ''}
      </span>
    </button>
  );
}
