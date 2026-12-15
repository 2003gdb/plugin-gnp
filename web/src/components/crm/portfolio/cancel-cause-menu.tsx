'use client';

// The short list César picks a cancellation cause from (owner, 2026-12-15). The insurer's own cause,
// when it gave one, comes first. Escape or a click outside closes it.
import { useEffect, useRef, type JSX } from 'react';
import { CANCEL_CAUSES } from '@/lib/crm/portfolio-fields';

export function CancelCauseMenu(props: {
  readonly suggested: string | null;
  readonly onPick: (cause: string) => void;
  readonly onClose: () => void;
}): JSX.Element {
  const { suggested, onPick, onClose } = props;
  const ref = useRef<HTMLDivElement>(null);
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    first.current?.focus();
  }, []);
  useEffect(() => {
    const onPointer = (e: PointerEvent): void => {
      const box = ref.current?.parentElement;
      if (box !== null && box !== undefined && e.target instanceof Node && !box.contains(e.target))
        onClose();
    };
    document.addEventListener('pointerdown', onPointer);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
    };
  }, [onClose]);
  const causes = [...CANCEL_CAUSES].sort(
    ([a], [b]) => Number(b === suggested) - Number(a === suggested),
  );
  return (
    <div
      ref={ref}
      role="group"
      aria-label="¿Por qué se canceló?"
      // Escape closes only this list, not the client card around it.
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }}
      className="absolute top-full right-0 z-20 mt-1 w-72 rounded-lg border border-neutral-200 bg-white p-1 shadow-[0_8px_24px_-6px_rgb(0_0_0/0.16)]"
    >
      <p className="px-2.5 pt-1.5 pb-1 text-xs font-semibold text-neutral-900">
        ¿Por qué se canceló?
      </p>
      {causes.map(([value, label], i) => (
        <button
          key={value}
          ref={i === 0 ? first : undefined}
          type="button"
          onClick={() => {
            onPick(value);
          }}
          className="flex w-full items-baseline justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-xs text-neutral-700 outline-none hover:bg-neutral-100 hover:text-neutral-900 focus-visible:bg-neutral-100 focus-visible:text-neutral-900"
        >
          {label}
          {value === suggested ? (
            <span className="shrink-0 text-[11px] text-neutral-500">Según la aseguradora</span>
          ) : null}
        </button>
      ))}
    </div>
  );
}
