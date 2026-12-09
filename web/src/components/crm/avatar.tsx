// Initials in a soft circle, and the colored pills for type and stage.
import type { JSX, ReactNode } from 'react';

function initials(name: string, fallback: string): string {
  const words = name
    .trim()
    .split(/\s+/)
    .filter((w) => /\p{L}/u.test(w));
  if (words.length === 0) {
    const digits = fallback.replace(/\D/g, '').slice(-2);
    return digits === '' ? '·' : digits;
  }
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

export type Tone = 'green' | 'blue' | 'amber' | 'red' | 'gray' | 'violet';

// Neutral pill with a colored dot: the color marks the stage without shouting.
const DOTS: Record<Tone, string> = {
  green: 'bg-emerald-500',
  blue: 'bg-sky-500',
  amber: 'bg-amber-500',
  red: 'bg-red-500',
  gray: 'bg-neutral-400',
  violet: 'bg-indigo-500',
};

export function Pill({ tone, children }: { tone: Tone; children: ReactNode }): JSX.Element {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-neutral-100 py-0.5 pr-2.5 pl-2 text-[12.5px] font-medium text-neutral-700">
      <span aria-hidden className={`h-1.5 w-1.5 rounded-full ${DOTS[tone]}`} />
      {children}
    </span>
  );
}
