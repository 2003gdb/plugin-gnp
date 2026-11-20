import type { JSX } from 'react';

interface StepIndicatorProps {
  step: number;
  total: number;
  /** When given, the steps already done are buttons that go back to that step. */
  onSelect?: ((step: number) => void) | undefined;
}

/** "Paso X de N" with a small segmented bar. */
export function StepIndicator({ step, total, onSelect }: StepIndicatorProps): JSX.Element {
  return (
    <div className="space-y-2">
      <p className="text-sm font-medium text-neutral-500">
        Paso {step} de {total}
      </p>
      <div className="flex gap-2" aria-hidden={onSelect === undefined}>
        {Array.from({ length: total }, (_, i) => {
          const n = i + 1;
          const bar = `block h-1.5 w-full rounded-full ${n <= step ? 'bg-neutral-900' : 'bg-neutral-200'}`;
          if (onSelect === undefined || n >= step) {
            return (
              <span key={n} className="flex-1">
                <span className={bar} />
              </span>
            );
          }
          return (
            <button
              key={n}
              type="button"
              aria-label={`Ir al paso ${String(n)}`}
              className="group -my-2 flex-1 py-2"
              onClick={() => {
                onSelect(n);
              }}
            >
              <span className={`${bar} group-hover:bg-neutral-600`} />
            </button>
          );
        })}
      </div>
    </div>
  );
}
