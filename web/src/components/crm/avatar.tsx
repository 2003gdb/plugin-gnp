// Initials in a soft circle, and the colored pills for type and stage.
import type { JSX, ReactNode } from 'react';

function initials(name: string, fallback: string): string {
  const words = name.trim().split(/\s+/).filter((w) => /\p{L}/u.test(w));
  if (words.length === 0) return fallback.replace(/\D/g, '').slice(-2) || '·';
  const first = words[0]?.[0] ?? '';
  const last = words.length > 1 ? (words[words.length - 1]?.[0] ?? '') : '';
  return (first + last).toUpperCase();
}

export function Avatar({
  name,
  fallback,
  size = 'sm',
}: {
  name: string;
  fallback: string;
  size?: 'sm' | 'lg';
}): JSX.Element {
  const box = size === 'lg' ? 'h-11 w-11 text-[15px]' : 'h-7 w-7 text-[10.5px]';
  return (
    <span
      aria-hidden
      className={`grid shrink-0 place-items-center rounded-full bg-neutral-200/70 font-semibold tracking-wide text-neutral-600 ${box}`}
    >
      {initials(name, fallback)}
    </span>
  );
}

export type Tone = 'green' | 'blue' | 'amber' | 'gray' | 'violet';

const TONES: Record<Tone, string> = {
  green: 'bg-emerald-50 text-emerald-700 ring-emerald-600/15',
  blue: 'bg-sky-50 text-sky-700 ring-sky-600/15',
  amber: 'bg-amber-50 text-amber-800 ring-amber-600/20',
  gray: 'bg-neutral-100 text-neutral-600 ring-neutral-500/15',
  violet: 'bg-violet-50 text-violet-700 ring-violet-600/15',
};

export function Pill({ tone, children }: { tone: Tone; children: ReactNode }): JSX.Element {
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-md px-1.5 py-0.5 text-xs font-medium ring-1 ring-inset ${TONES[tone]}`}
    >
      {children}
    </span>
  );
}
