'use client';

// Progress while files go one by one, and the per-file result with Undo.
import type { JSX } from 'react';
import { CheckCircleIcon, WarningIcon, XCircleIcon } from '../icons';
import type { ApplyCounts } from './types';
import type { RolledBack, SaveResult } from './use-upload-flow';

export function ProgressView(props: {
  readonly step: 'review' | 'save';
  readonly done: number;
  readonly total: number;
}): JSX.Element {
  const current = Math.min(props.done + 1, props.total);
  const percent = props.total === 0 ? 0 : Math.round((props.done / props.total) * 100);
  return (
    <div className="space-y-3 py-6 text-center" role="status" aria-live="polite">
      <p className="text-[14px] font-medium text-neutral-900">
        {props.step === 'review' ? 'Revisando' : 'Guardando'} {current} de {props.total}
      </p>
      <div className="mx-auto h-1 w-48 overflow-hidden rounded-full bg-neutral-100">
        <div
          className="h-full rounded-full bg-neutral-900 transition-[width] duration-200"
          style={{ width: `${String(percent)}%` }}
        />
      </div>
    </div>
  );
}

function plural(count: number, one: string, many: string): string {
  return `${String(count)} ${count === 1 ? one : many}`;
}

function countsText(counts: ApplyCounts): string {
  const parts: string[] = [];
  if (counts.newPolicies > 0)
    parts.push(plural(counts.newPolicies, 'póliza nueva', 'pólizas nuevas'));
  if (counts.updatedPolicies > 0) {
    parts.push(plural(counts.updatedPolicies, 'actualizada', 'actualizadas'));
  }
  return parts.length > 0 ? parts.join(' · ') : 'Guardado';
}

function ResultRow({ result }: { readonly result: SaveResult }): JSX.Element {
  const failed = result.status === 'failed';
  const text =
    result.status === 'saved' && result.counts !== undefined
      ? countsText(result.counts)
      : result.status === 'already'
        ? 'Ya estaba cargado'
        : (result.message ?? 'No se pudo guardar. Intenta de nuevo.');
  return (
    <li className="flex items-start gap-2 rounded-xl border border-neutral-200/80 px-3.5 py-2.5">
      <span
        className={
          failed
            ? 'text-red-600'
            : result.status === 'already'
              ? 'text-neutral-400'
              : 'text-emerald-600'
        }
      >
        {failed ? (
          <XCircleIcon />
        ) : result.status === 'already' ? (
          <WarningIcon />
        ) : (
          <CheckCircleIcon />
        )}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[13px] font-medium text-neutral-900">{result.name}</p>
        <p className={`text-xs ${failed ? 'text-red-700' : 'text-neutral-500'}`}>{text}</p>
      </div>
    </li>
  );
}

function rolledBackText(rolledBack: RolledBack): string {
  const parts = ['Se deshizo la carga.'];
  if (rolledBack.deletedPolicies > 0) {
    parts.push(
      `Se quitaron ${plural(rolledBack.deletedPolicies, 'póliza nueva', 'pólizas nuevas')}.`,
    );
  }
  return parts.join(' ');
}

export function ResultView(props: {
  readonly results: readonly SaveResult[];
  readonly rollingBack: boolean;
  readonly rolledBack: RolledBack | null;
  readonly rollbackError: string | null;
  readonly onUndo: () => void;
  readonly onDone: () => void;
}): JSX.Element {
  const saved = props.results.filter((r) => r.status === 'saved').length;
  const canUndo = saved > 0 && props.rolledBack === null;
  const failed = props.results.filter((r) => r.status === 'failed').length;
  return (
    <div className="space-y-4">
      <p className="text-[14px] font-medium text-neutral-900">
        {failed === 0
          ? 'Carga lista'
          : `Se guardaron ${String(saved)} de ${String(props.results.length)}`}
      </p>
      <ul className="space-y-2">
        {props.results.map((result, index) => (
          <ResultRow key={`${result.name}:${String(index)}`} result={result} />
        ))}
      </ul>
      {props.rolledBack !== null ? (
        <p className="rounded-xl border border-neutral-200/80 bg-neutral-50 px-4 py-3 text-[13px] text-neutral-700">
          {rolledBackText(props.rolledBack)}
        </p>
      ) : null}
      {props.rollbackError !== null ? (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
          {props.rollbackError}
        </p>
      ) : null}
      <div className="flex items-center justify-end gap-2 pt-1">
        {canUndo ? (
          <button
            type="button"
            disabled={props.rollingBack}
            onClick={props.onUndo}
            className="press rounded-md border border-neutral-200 bg-white px-3 py-1.5 text-[13px] font-medium text-neutral-700 transition-[background-color,border-color,transform] duration-150 hover:bg-neutral-50 disabled:opacity-50"
          >
            {props.rollingBack ? 'Deshaciendo…' : 'Deshacer carga'}
          </button>
        ) : null}
        <button
          type="button"
          onClick={props.onDone}
          className="press rounded-md bg-neutral-900 px-3.5 py-1.5 text-[13px] font-medium text-white transition-[background-color,transform] duration-150 hover:bg-neutral-800"
        >
          Listo
        </button>
      </div>
    </div>
  );
}
