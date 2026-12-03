'use client';

import { useId, useRef } from 'react';
import type { JSX } from 'react';
import { fieldDef, type Entity } from '@/lib/crm/portfolio-fields';
import type { Portfolio } from '@/lib/crm/portfolio-types';
import { ClockIcon, CloseIcon } from './icons';

type Change = Portfolio['changes'][number];

const ENTITIES: readonly Entity[] = ['contact', 'vehicle', 'policy', 'quote'];
const LABELS: Record<Entity, string> = { contact: 'Persona', vehicle: 'Auto', policy: 'Póliza', quote: 'Cotización' };
const RETIRED_LABELS: Readonly<Record<string, string>> = {
  children_count: 'Número de hijos',
  spouse_name: 'Nombre de esposa(o)',
};
const DATE = new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeStyle: 'short' });
const ICON_BUTTON =
  'press grid size-10 shrink-0 place-items-center rounded-lg text-neutral-600 hover:bg-neutral-100 focus-visible:outline-2 focus-visible:outline-neutral-600';

function valueText(value: unknown): string {
  if (value === null || value === undefined || value === '') return 'Sin dato';
  if (typeof value === 'boolean') return value ? 'Sí' : 'No';
  if (Array.isArray(value))
    return value.length === 0 ? 'Sin dato' : value.map(valueText).join(', ');
  return typeof value === 'string' ? value : JSON.stringify(value);
}

function HistoryEntry({ change }: { change: Change }): JSX.Element {
  const entity = ENTITIES.find((item) => item === change.entity);
  const label =
    (entity === undefined ? undefined : fieldDef(entity, change.field)?.label) ??
    (entity === 'contact' ? RETIRED_LABELS[change.field] : undefined) ??
    change.field.replaceAll('_', ' ');
  const added = change.field === '(alta)';
  return (
    <li className="space-y-2 py-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className="min-w-0 text-sm font-medium">
          {added ? 'Registro agregado' : label}
          {entity === undefined ? null : (
            <span className="ml-2 text-xs font-normal text-neutral-500">· {LABELS[entity]}</span>
          )}
        </p>
        <time dateTime={change.changed_at} className="text-xs text-neutral-500 tabular-nums">
          {DATE.format(new Date(change.changed_at))}
        </time>
      </div>
      {added ? null : (
        <dl className="grid grid-cols-2 gap-3 rounded-lg bg-neutral-50 px-3 py-2 text-sm">
          <div className="min-w-0">
            <dt className="text-xs text-neutral-500">Antes</dt>
            <dd className="whitespace-pre-wrap wrap-anywhere text-neutral-600">
              {valueText(change.old_value)}
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="text-xs text-neutral-500">Después</dt>
            <dd className="whitespace-pre-wrap wrap-anywhere">{valueText(change.new_value)}</dd>
          </div>
        </dl>
      )}
    </li>
  );
}

interface HistoryProps {
  changes: Portfolio['changes'];
  loading: boolean;
  error: boolean;
}

function HistoryList({ changes, loading, error }: HistoryProps): JSX.Element {
  if (changes.length === 0) {
    let message = 'Aún no hay cambios.';
    if (loading) message = 'Cargando historial…';
    if (error) message = 'No se pudo cargar el historial.';
    return (
      <p aria-live="polite" className="px-5 py-6 text-sm text-neutral-600">
        {message}
      </p>
    );
  }
  return (
    <ol className="divide-y divide-neutral-100 px-5">
      {changes.map((change, index) => (
        <HistoryEntry key={index} change={change} />
      ))}
    </ol>
  );
}

export function ClientHistory({ changes, loading, error }: HistoryProps): JSX.Element {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  return (
    <>
      <button
        type="button"
        aria-label="Abrir historial de cambios"
        aria-haspopup="dialog"
        title="Historial de cambios"
        className={ICON_BUTTON}
        onClick={(event) => {
          event.currentTarget.focus();
          dialog.current?.showModal();
        }}
      >
        <ClockIcon />
      </button>
      <dialog
        ref={dialog}
        aria-labelledby={title}
        onCancel={(event) => {
          event.stopPropagation();
        }}
        className="m-auto max-h-[min(75dvh,42rem)] w-[calc(100%_-_2rem)] max-w-lg overflow-y-auto rounded-2xl border border-neutral-200 bg-white p-0 text-neutral-900 shadow-xl backdrop:bg-neutral-900/25"
      >
        <div className="sticky top-0 flex items-center justify-between gap-3 border-b border-neutral-100 bg-white py-2 pr-3 pl-5">
          <h2 id={title} className="font-semibold">
            Historial de cambios
          </h2>
          <button
            type="button"
            aria-label="Cerrar historial de cambios"
            className={ICON_BUTTON}
            onClick={() => dialog.current?.close()}
          >
            <CloseIcon />
          </button>
        </div>
        <HistoryList changes={changes} loading={loading} error={error} />
      </dialog>
    </>
  );
}
