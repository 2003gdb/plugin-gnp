'use client';

// The frame every field shares: a label (above or beside) and a quiet box. The inputs inside it
// (text, select, date) live next to this file, so a change here reaches every form in the CRM.
import type { ComponentProps, JSX, ReactNode } from 'react';
import { ChevronIcon } from '../icons';

// The hover tint is off while another field has focus: after Tab the pointer still rests on the
// row just left, and it must not look like the active one.
export const CONTROL =
  'w-full rounded-md bg-transparent px-2 py-1.5 text-[14px] text-neutral-900 outline-none transition-colors placeholder:text-neutral-400 disabled:opacity-50 [body:not(:has(:is(input,textarea,select):focus))_&:hover]:bg-neutral-100/80 focus:bg-white focus:ring-1 focus:ring-neutral-300';

/** The quiet box around a control that has its label elsewhere. */
export function ControlBox({ children }: { children: ReactNode }): JSX.Element {
  return (
    <div className="min-w-0 rounded-md bg-white ring-1 ring-inset ring-neutral-200">{children}</div>
  );
}

/** `stacked`: label above a boxed control (forms). Otherwise label left, value right (property sheets). */
export function PropRow({
  label,
  children,
  stacked,
  mark,
}: {
  label: string;
  children: ReactNode;
  stacked?: boolean | undefined;
  /** A short flag after the label (the "Revisa" of a value read from a photo). */
  mark?: ReactNode;
}): JSX.Element {
  if (stacked === true) {
    return (
      <div className="grid min-w-0 content-start gap-0.5">
        <span className="flex min-w-0 items-center gap-2 px-2 text-xs font-medium text-neutral-600">
          {label}
          {mark}
        </span>
        <div className="min-w-0 rounded-md bg-white ring-1 ring-inset ring-neutral-200">
          {children}
        </div>
      </div>
    );
  }
  return (
    <div className="grid grid-cols-[112px_minmax(0,1fr)] items-start gap-2">
      <span className="pt-2 text-[13px] text-neutral-500">{label}</span>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export function SelectWithChevron({ className, ...props }: ComponentProps<'select'>): JSX.Element {
  return (
    <span className="relative block min-w-0">
      <select {...props} className={`w-full appearance-none pr-8 ${className ?? ''}`} />
      <span className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center text-neutral-500">
        <span className="rotate-90 [&>svg]:size-3.5">
          <ChevronIcon />
        </span>
      </span>
    </span>
  );
}
