'use client';

// "Datos por revisar" as a guided flow (owner, 2026-12-14): one button takes the agent to the first
// field to review; once that field is saved, the bottom notice offers the next one, and so on.
import { useEffect, useRef, useState, type JSX } from 'react';
import { WarningIcon } from '../icons';
import { useContactEditing } from '../contact-editing';

const LAST = 'import';

/** Fields with something to review, "Notas de la importación" always last. */
function orderedFields(notes: ReadonlyMap<string, readonly string[]>): string[] {
  const fields = Array.from(notes.keys()).filter((field) => field !== LAST);
  return notes.has(LAST) ? [...fields, LAST] : fields;
}

export function usePolicyReviewFlow(input: {
  readonly policyId: string;
  readonly notes: ReadonlyMap<string, readonly string[]>;
  readonly labelOf: (field: string) => string;
  readonly goTo: (field: string) => void;
}): {
  /** The notes still to review: fields already reviewed drop out. */
  readonly active: ReadonlyMap<string, readonly string[]>;
  readonly pending: readonly string[];
  readonly start: () => void;
} {
  const [done, setDone] = useState<ReadonlySet<string>>(() => new Set());
  const editing = useContactEditing();
  const active = new Map([...input.notes].filter(([field]) => !done.has(field)));
  const pending = orderedFields(active);
  const latest = useRef({ pending, ...input });
  useEffect(() => {
    latest.current = { pending, ...input };
  });

  const markDone = (field: string): void => {
    setDone((prev) => new Set(prev).add(field));
  };
  const go = (field: string): void => {
    latest.current.goTo(field);
    if (field === LAST) markDone(field);
  };

  const { setSaveHook } = editing;
  const { policyId } = input;
  useEffect(() => {
    setSaveHook(policyId, (saved) => {
      const { pending: left, labelOf } = latest.current;
      if (!left.includes(saved)) return null;
      markDone(saved);
      const rest = left.filter((field) => field !== saved);
      const [next] = rest;
      if (next === undefined) return { message: `${labelOf(saved)} corregido · Nada más por revisar` };
      return {
        message: `${labelOf(saved)} corregido`,
        next: { label: `Siguiente: ${labelOf(next)} →`, run: () => { go(next); } },
      };
    });
    return () => {
      setSaveHook(policyId, null);
    };
    // The hook reads everything through `latest`, so it is registered once per policy.
  }, [setSaveHook, policyId]);

  return {
    active,
    pending,
    start: () => {
      const [first] = pending;
      if (first !== undefined) go(first);
    },
  };
}

export function ReviewBanner(props: {
  readonly pending: readonly string[];
  readonly labelOf: (field: string) => string;
  readonly onStart: () => void;
}): JSX.Element | null {
  const [first] = props.pending;
  if (first === undefined) return null;
  const label = first === LAST ? 'Notas de la importación' : props.labelOf(first);
  return (
    <div className="my-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-md bg-red-50 px-3 py-2.5 ring-1 ring-inset ring-red-200/80">
      <p className="flex items-center gap-1.5 text-xs font-semibold text-red-900">
        <span aria-hidden className="text-red-600 [&>svg]:size-3.5">
          <WarningIcon />
        </span>
        Datos por revisar
        <span className="font-normal text-red-800/80 tabular-nums">· {props.pending.length}</span>
      </p>
      <button
        type="button"
        onClick={props.onStart}
        className="press inline-flex min-h-7 items-center rounded-md bg-red-600 px-2.5 text-xs font-medium text-white transition-[background-color] duration-120 hover:bg-red-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
      >
        Revisar {label} →
      </button>
    </div>
  );
}
