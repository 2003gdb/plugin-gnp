// A ramo's line icon in its own color, and icon + name in the neutral box (owner, 2026-12-12: "Juego 1
// con B", Otro as "...", Hogar the plain house, Daños the flame). Same drawing rules as icons.tsx.
import type { JSX, ReactNode } from 'react';
import { LINES, type Line } from '@/types';

const ICONS: Record<Line, ReactNode> = {
  autos: (
    <>
      <rect x="3" y="11" width="18" height="6" rx="2" />
      <path d="M5 11l1.5-4A2 2 0 0 1 8.4 5.6h7.2a2 2 0 0 1 1.9 1.4L19 11" />
      <path d="M6 17v2.5M18 17v2.5M7 14h1M16 14h1" />
    </>
  ),
  vida: (
    <path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20z" />
  ),
  gastos_medicos: (
    <>
      <path d="M5 3.5v4.5a4 4 0 0 0 8 0V3.5" />
      <path d="M9 12v2.5a5 5 0 0 0 10 0V12" />
      <circle cx="19" cy="10" r="2" />
    </>
  ),
  hogar: (
    <>
      <path d="M3 11 12 4l9 7" />
      <path d="M5 9.5V20h14V9.5M10 20v-5h4v5" />
    </>
  ),
  danos: (
    <path d="M12 3c.8 3 5 5.2 5 10a5 5 0 0 1-10 0c0-2.6 1.4-4.2 2.6-5.2.2 1.7 1 2.8 2 3.2.4-3-1-5.4.4-8z" />
  ),
  otro: (
    <>
      <circle cx="6" cy="12" r="1.2" />
      <circle cx="12" cy="12" r="1.2" />
      <circle cx="18" cy="12" r="1.2" />
    </>
  ),
};

const COLORS: Record<Line, string> = {
  autos: 'text-blue-600',
  vida: 'text-pink-600',
  gastos_medicos: 'text-teal-600',
  hogar: 'text-amber-700',
  danos: 'text-violet-600',
  otro: 'text-neutral-500',
};

const asLine = (line: string): Line => LINES.find(({ value }) => value === line)?.value ?? 'otro';

const labelOf = (line: string): string => LINES.find(({ value }) => value === line)?.label ?? line;

/** Unknown ramo values from imports get Otro's icon. */
export function LineIcon({ line, size = 14 }: { line: string; size?: number }): JSX.Element {
  const key = asLine(line);
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      className={`shrink-0 ${COLORS[key]}`}
    >
      {ICONS[key]}
    </svg>
  );
}

export function LineTag({ line }: { line: string }): JSX.Element {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-md bg-neutral-100 py-0.5 pr-1.5 pl-1 text-[12.5px] whitespace-nowrap text-neutral-700">
      <LineIcon line={line} />
      {labelOf(line)}
    </span>
  );
}
