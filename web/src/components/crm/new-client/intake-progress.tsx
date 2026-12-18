import type { JSX } from 'react';

export function IntakeProgress(props: {
  current: number;
  total: number;
  complete: boolean;
}): JSX.Element {
  const step = props.current + 1;
  const label = props.complete ? 'Completado' : `Paso ${String(step)} de ${String(props.total)}`;
  return (
    <div
      role="progressbar"
      aria-label="Progreso"
      aria-valuemin={0}
      aria-valuemax={props.total}
      aria-valuenow={props.complete ? props.total : props.current}
      aria-valuetext={label}
      className="shrink-0 px-5 pt-2 pb-4"
    >
      <p className="mb-2 text-xs font-medium text-neutral-600 tabular-nums">{label}</p>
      <div className="flex gap-1.5" aria-hidden="true">
        {Array.from({ length: props.total }, (_, index) => (
          <span
            key={index}
            className={`h-1 flex-1 rounded-full motion-safe:transition-colors motion-safe:duration-200 ${
              props.complete || index < props.current
                ? 'bg-emerald-600'
                : index === props.current
                  ? 'bg-neutral-900'
                  : 'bg-neutral-200'
            }`}
          />
        ))}
      </div>
    </div>
  );
}
