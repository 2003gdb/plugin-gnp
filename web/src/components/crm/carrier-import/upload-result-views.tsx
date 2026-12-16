'use client';

// Progress while files go one by one, and the per-file result with Undo.
import type { JSX } from 'react';
import { CheckCircleIcon, XCircleIcon } from '../icons';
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
        {props.step === 'review' ? 'Revisando archivos' : 'Guardando reportes'}
      </p>
      <div className="mx-auto h-1 w-48 overflow-hidden rounded-full bg-neutral-100">
        <div
          className="h-full rounded-full bg-neutral-900 transition-[width] duration-200"
          style={{ width: `${String(percent)}%` }}
        />
      </div>
      <p className="text-xs tabular-nums text-neutral-600">
        {current} de {props.total}
      </p>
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
    parts.push(plural(counts.updatedPolicies, 'póliza actualizada', 'pólizas actualizadas'));
  }
  return parts.length > 0 ? parts.join(' · ') : 'Reporte guardado';
}

function ResultRow({ result }: { readonly result: SaveResult }): JSX.Element {
  const failed = result.status === 'failed';
  const title = result.reportTitle ?? result.name;
  const text =
    result.status === 'saved' && result.counts !== undefined
      ? countsText(result.counts)
      : result.status === 'already'
        ? 'Ya estaba cargado'
        : (result.message ?? 'No se pudo guardar. Intenta de nuevo.');
  return (
    <li className="flex items-start gap-2 py-2.5">
      <span className={failed ? 'text-red-700' : 'text-neutral-600'}>
        {failed ? <XCircleIcon /> : <CheckCircleIcon />}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium break-words text-neutral-900">
          {result.carrierLabel === null ? title : `${result.carrierLabel} · ${title}`}
        </p>
        {result.reportTitle !== null ? (
          <p className="text-xs break-words text-neutral-600">{result.name}</p>
        ) : null}
        <p className={`text-xs ${failed ? 'text-red-700' : 'text-neutral-600'}`}>{text}</p>
      </div>
    </li>
  );
}

export const UNDO_PARTIAL_NOTE =
  'Deshacer carga retira el reporte y las pólizas nuevas, pero conserva los cambios aplicados a pólizas existentes.';

export function hasUpdatedPolicies(results: readonly SaveResult[]): boolean {
  return results.some((r) => r.status === 'saved' && (r.counts?.updatedPolicies ?? 0) > 0);
}

export function rolledBackText(rolledBack: RolledBack, updatedExisting = false): string {
  const parts = ['Se deshizo la carga.'];
  if (rolledBack.deletedPolicies > 0) {
    parts.push(
      `Se quitaron ${plural(rolledBack.deletedPolicies, 'póliza nueva', 'pólizas nuevas')}.`,
    );
  }
  if (updatedExisting) {
    parts.push('Los cambios aplicados a pólizas existentes se conservaron.');
  }
  return parts.join(' ');
}

function resultMessage(saved: number, failed: number, total: number): string {
  if (failed === 1) return 'Un reporte quedó sin guardar.';
  if (failed > 1) return `${String(failed)} reportes quedaron sin guardar.`;
  if (saved === 0)
    return total === 1 ? 'El reporte ya estaba cargado.' : 'Los reportes ya estaban cargados.';
  return `${plural(saved, 'reporte guardado', 'reportes guardados')}.`;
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
  const updatedExisting = hasUpdatedPolicies(props.results);
  const failed = props.results.filter((r) => r.status === 'failed').length;
  return (
    <div className="space-y-4">
      <p role="status" className="text-sm font-medium text-neutral-900">
        {props.rolledBack === null
          ? resultMessage(saved, failed, props.results.length)
          : rolledBackText(props.rolledBack, updatedExisting)}
      </p>
      {props.rolledBack === null ? (
        <ul className="divide-y divide-neutral-200 border-t border-neutral-200">
          {props.results.map((result, index) => (
            <ResultRow key={`${result.name}:${String(index)}`} result={result} />
          ))}
        </ul>
      ) : null}
      {canUndo && updatedExisting ? (
        <p className="text-xs leading-relaxed text-neutral-600">{UNDO_PARTIAL_NOTE}</p>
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
          disabled={props.rollingBack}
          onClick={props.onDone}
          className="press rounded-md bg-neutral-900 px-3.5 py-1.5 text-[13px] font-medium text-white transition-[background-color,transform] duration-150 hover:bg-neutral-800 disabled:opacity-50"
        >
          Listo
        </button>
      </div>
    </div>
  );
}
