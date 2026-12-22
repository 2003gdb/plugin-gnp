'use client';

import { useState, type JSX } from 'react';
import { TrashIcon } from '../icons';

export function DiscardDraftButton(props: {
  disabled: boolean;
  onDiscard: () => void;
}): JSX.Element {
  const [confirming, setConfirming] = useState(false);

  if (confirming) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs text-neutral-700">
        <span>¿Descartar borrador?</span>
        <button
          type="button"
          disabled={props.disabled}
          onClick={() => {
            setConfirming(false);
            props.onDiscard();
          }}
          className="press rounded px-1.5 py-0.5 font-medium text-red-700 hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-neutral-700 disabled:opacity-40"
        >
          Sí
        </button>
        <button
          type="button"
          disabled={props.disabled}
          onClick={() => {
            setConfirming(false);
          }}
          className="press rounded px-1.5 py-0.5 font-medium text-neutral-600 hover:bg-neutral-100 focus-visible:outline-2 focus-visible:outline-neutral-700 disabled:opacity-40"
        >
          No
        </button>
      </span>
    );
  }

  return (
    <button
      type="button"
      disabled={props.disabled}
      onClick={() => {
        setConfirming(true);
      }}
      className="press inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs font-medium text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900 focus-visible:outline-2 focus-visible:outline-neutral-700 disabled:opacity-40 [&_svg]:size-3.5"
    >
      <TrashIcon />
      Descartar borrador
    </button>
  );
}

export function IntakeProgress(props: {
  current: number;
  total: number;
  complete: boolean;
  onDiscard?: (() => void) | undefined;
  discardDisabled?: boolean | undefined;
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
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-neutral-600 tabular-nums">{label}</p>
        {!props.complete && props.onDiscard !== undefined ? (
          <DiscardDraftButton
            disabled={props.discardDisabled === true}
            onDiscard={props.onDiscard}
          />
        ) : null}
      </div>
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
