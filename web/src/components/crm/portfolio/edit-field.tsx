'use client';

// One field with its value and an "Editar" button. Editing opens a window: type the new value, review
// the change ("de A a B") and confirm. Nothing saves on typing: a change needs a deliberate confirm.
import { useRef, useState, useTransition } from 'react';
import type { JSX } from 'react';
import { editFieldAction } from '@/app/(app)/clientes/portfolio-actions';
import { parseFieldValue, showValue, type Entity, type FieldDef } from '@/lib/crm/portfolio-fields';
import { orText } from '@/lib/crm/portfolio-types';

export interface EditTarget {
  readonly entity: Entity;
  readonly id: string;
  readonly updatedAt: string;
  readonly agentId?: string | undefined;
}

const asInput = (def: FieldDef, value: unknown): string =>
  value === null || value === undefined
    ? ''
    : typeof value === 'string'
      ? value
      : typeof value === 'number' || typeof value === 'boolean'
        ? String(value)
        : '';

export function EditableRow(props: {
  def: FieldDef;
  value: unknown;
  target: EditTarget;
  warn?: string | null;
  onDone: () => void;
}): JSX.Element {
  const dialog = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] = useState('');
  const [step, setStep] = useState<'edit' | 'confirm'>('edit');
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const shown = showValue(props.def, props.value);
  const next = parseFieldValue(props.def, draft);
  const open = (): void => {
    setDraft(asInput(props.def, props.value));
    setStep('edit');
    setError(undefined);
    dialog.current?.showModal();
  };
  const confirm = (): void => {
    start(async () => {
      const res = await editFieldAction({
        entity: props.target.entity,
        id: props.target.id,
        field: props.def.field,
        raw: draft,
        expectedUpdatedAt: props.target.updatedAt,
        ...(props.target.agentId === undefined ? {} : { agentId: props.target.agentId }),
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      dialog.current?.close();
      props.onDone();
    });
  };
  return (
    <div className="flex items-start justify-between gap-3 border-b border-neutral-100 py-2 text-sm">
      <div className="min-w-0">
        <p className="text-xs text-neutral-500">{props.def.label}</p>
        <p className="break-words">
          {shown === '' ? <span className="text-neutral-400">Sin dato</span> : shown}
        </p>
        {props.warn === undefined || props.warn === null ? null : (
          <p className="text-xs text-amber-700">⚠ {props.warn}</p>
        )}
      </div>
      <button type="button" className="shrink-0 text-xs text-neutral-600 underline" onClick={open}>
        Editar
      </button>
      <dialog
        ref={dialog}
        className="m-auto w-[min(420px,calc(100vw-2rem))] rounded-xl p-5 backdrop:bg-neutral-900/30"
      >
        <h3 className="mb-3 font-medium">{props.def.label}</h3>
        {step === 'edit' ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (next.ok) setStep('confirm');
              else setError(next.error);
            }}
            className="space-y-3"
          >
            <FieldInput def={props.def} value={draft} onChange={setDraft} />
            {error === undefined ? null : <p className="text-sm text-red-700">{error}</p>}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                className="rounded-md px-3 py-1.5 text-sm"
                onClick={() => dialog.current?.close()}
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="rounded-md bg-neutral-900 px-3 py-1.5 text-sm text-white"
              >
                Revisar cambio
              </button>
            </div>
          </form>
        ) : (
          <div className="space-y-3 text-sm">
            <p>
              Cambiar de <strong>{shown === '' ? 'sin dato' : shown}</strong> a{' '}
              <strong>{next.ok ? orText(showValue(props.def, next.value), 'sin dato') : ''}</strong>
              .
            </p>
            <p className="text-xs text-neutral-500">
              Queda registrado quién hizo el cambio y el valor anterior.
            </p>
            {error === undefined ? null : <p className="text-red-700">{error}</p>}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                className="rounded-md px-3 py-1.5"
                onClick={() => {
                  setStep('edit');
                }}
              >
                Volver
              </button>
              <button
                type="button"
                disabled={pending}
                className="rounded-md bg-neutral-900 px-3 py-1.5 text-white"
                onClick={confirm}
              >
                {pending ? 'Guardando…' : 'Confirmar'}
              </button>
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
}

export function FieldInput(props: {
  def: FieldDef;
  value: string;
  onChange: (v: string) => void;
}): JSX.Element {
  const cls = 'w-full rounded-md border border-neutral-300 px-3 py-2 text-sm';
  if (props.def.kind === 'select' || props.def.kind === 'bool')
    return (
      <select
        className={cls}
        value={props.value}
        onChange={(e) => {
          props.onChange(e.target.value);
        }}
      >
        <option value="">Sin dato</option>
        {props.def.options?.map(([v, label]) => (
          <option key={v} value={v}>
            {label}
          </option>
        ))}
      </select>
    );
  return (
    <input
      className={cls}
      type={props.def.kind === 'date' ? 'date' : 'text'}
      inputMode={props.def.kind === 'number' ? 'decimal' : undefined}
      maxLength={props.def.max}
      value={props.value}
      onChange={(e) => {
        props.onChange(e.target.value);
      }}
    />
  );
}
