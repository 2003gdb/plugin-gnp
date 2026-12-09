'use client';

// Stage-specific views for the Momento 1 upload modal: applied summary, confirmation guardrails, and blocked guidance.
import type { JSX } from 'react';
import { fieldLabel, REPORT_KIND_LABELS, type FileInspection, type UploadSummary } from './types';

function summaryMetrics(
  summary: UploadSummary,
): readonly { readonly label: string; readonly value: number }[] {
  const candidates = [
    { label: 'Pagos', value: summary.paidReceipts },
    { label: 'Rechazos', value: summary.rejectedReceipts },
    { label: 'Cancelaciones', value: summary.cancelledReceipts },
    { label: 'Renovaciones', value: summary.renewals },
    { label: 'Pólizas nuevas', value: summary.newPolicies },
  ];
  return candidates.filter((entry) => entry.value > 0);
}

function alreadyImportedText(count: number): string {
  return count === 1
    ? '1 archivo ya estaba importado.'
    : `${String(count)} archivos ya estaban importados.`;
}

function AppliedMetrics({ summary }: { readonly summary: UploadSummary }): JSX.Element {
  const metrics = summaryMetrics(summary);
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 text-[14px] font-medium text-neutral-900">
        <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-emerald-50 text-xs text-emerald-600">
          ✓
        </span>
        Datos actualizados
      </div>
      {metrics.length > 0 ? (
        <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {metrics.map((item) => (
            <div
              key={item.label}
              className="rounded-lg border border-neutral-200/70 bg-neutral-50/70 px-3 py-2"
            >
              <dt className="text-[11px] text-neutral-500">{item.label}</dt>
              <dd className="text-base font-semibold text-neutral-900 tabular-nums">
                {item.value}
              </dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="text-[13px] text-neutral-600">
          Se procesaron {summary.totalFiles} archivo{summary.totalFiles === 1 ? '' : 's'}{' '}
          correctamente.
        </p>
      )}
      {summary.alreadyImported > 0 ? (
        <p className="text-xs text-neutral-500 tabular-nums">
          {alreadyImportedText(summary.alreadyImported)}
        </p>
      ) : null}
    </div>
  );
}

export function AppliedView(props: {
  readonly summary: UploadSummary;
  readonly canRollback: boolean;
  readonly rollingBack: boolean;
  readonly rolledBack: boolean;
  readonly rollbackError: string | null;
  readonly onRollback: () => void;
  readonly onDone: () => void;
}): JSX.Element {
  const allAlreadyImported =
    props.summary.totalFiles > 0 && props.summary.alreadyImported >= props.summary.totalFiles;
  const showRollback = props.canRollback && !props.rolledBack && !allAlreadyImported;

  return (
    <div className="space-y-4">
      {props.rolledBack ? (
        <div className="rounded-xl border border-neutral-200/80 bg-neutral-50 px-4 py-3 text-[13px] text-neutral-700">
          Subida deshecha. Los datos volvieron a su estado anterior.
        </div>
      ) : allAlreadyImported ? (
        <div className="rounded-xl border border-neutral-200/80 bg-neutral-50 px-4 py-3 text-[13px] text-neutral-700">
          Estos archivos ya estaban importados sin cambios nuevos.
        </div>
      ) : (
        <AppliedMetrics summary={props.summary} />
      )}
      {props.rollbackError !== null ? (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
          {props.rollbackError}
        </p>
      ) : null}
      <div className="flex items-center justify-end gap-2 pt-1">
        {showRollback ? (
          <button
            type="button"
            disabled={props.rollingBack}
            onClick={props.onRollback}
            className="press rounded-md border border-neutral-200 bg-white px-3 py-1.5 text-[13px] font-medium text-neutral-700 transition-[background-color,border-color,transform] duration-150 hover:bg-neutral-50 disabled:opacity-50"
          >
            {props.rollingBack ? 'Deshaciendo…' : 'Deshacer subida'}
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

function MappingTable({ file }: { readonly file: FileInspection }): JSX.Element | null {
  if (file.detectionMode !== 'fallback_needs_confirmation' || file.proposedMapping.length === 0) {
    return null;
  }
  return (
    <table className="mt-2 w-full text-left text-xs">
      <thead>
        <tr className="border-b border-neutral-200 text-neutral-400">
          <th className="py-1 font-medium">Campo</th>
          <th className="py-1 font-medium">Columna detectada</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-neutral-100 text-neutral-700">
        {file.proposedMapping.map((entry) => (
          <tr key={`${entry.canonicalField}:${entry.matchedHeader}`}>
            <td className="py-1 pr-2 font-medium">{fieldLabel(entry.canonicalField)}</td>
            <td className="py-1">{entry.matchedHeader}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function NeedsConfirmationView(props: {
  readonly files: readonly FileInspection[];
  readonly busy: boolean;
  readonly onCancel: () => void;
  readonly onConfirm: () => void;
}): JSX.Element {
  return (
    <div className="space-y-4">
      <div className="space-y-2.5">
        {props.files.map((file) => (
          <div
            key={file.fileName}
            className="rounded-xl border border-amber-200/80 bg-amber-50/50 px-3.5 py-3"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="truncate text-[13px] font-medium text-neutral-900">{file.fileName}</p>
              {file.reportKind !== null ? (
                <span className="shrink-0 rounded-full bg-white px-2 py-0.5 text-[11px] font-medium text-neutral-600">
                  {REPORT_KIND_LABELS[file.reportKind]}
                </span>
              ) : null}
            </div>
            {file.guidance.length > 0 ? (
              <ul className="mt-1.5 space-y-1 text-xs text-neutral-700">
                {file.guidance.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            ) : null}
            <MappingTable file={file} />
          </div>
        ))}
      </div>
      <div className="flex items-center justify-end gap-2">
        <button
          type="button"
          disabled={props.busy}
          onClick={props.onCancel}
          className="press rounded-md border border-neutral-200 bg-white px-3 py-1.5 text-[13px] font-medium text-neutral-700 transition-[background-color,transform] duration-150 hover:bg-neutral-50 disabled:opacity-50"
        >
          Cancelar
        </button>
        <button
          type="button"
          disabled={props.busy}
          onClick={props.onConfirm}
          className="press rounded-md bg-neutral-900 px-3.5 py-1.5 text-[13px] font-medium text-white transition-[background-color,transform] duration-150 hover:bg-neutral-800 disabled:opacity-50"
        >
          {props.busy ? 'Subiendo…' : 'Confirmar y subir'}
        </button>
      </div>
    </div>
  );
}

function blockedGuidance(file: FileInspection): readonly string[] {
  if (file.guardrails.includes('scientific_notation_corrupted')) {
    return [
      'Sube el archivo tal cual lo descargaste del portal, sin abrirlo ni guardarlo en Excel.',
    ];
  }
  if (file.guidance.length > 0) return file.guidance;
  return [
    'No pudimos reconocer este archivo. Sube el archivo tal cual lo descargaste del portal, sin abrirlo ni guardarlo en Excel.',
  ];
}

export function BlockedView(props: {
  readonly files: readonly FileInspection[];
  readonly onRetry: () => void;
  readonly onClose: () => void;
}): JSX.Element {
  return (
    <div className="space-y-4">
      <div className="space-y-2.5">
        {props.files.map((file) => (
          <div
            key={file.fileName}
            className="rounded-xl border border-red-200/80 bg-red-50/50 px-3.5 py-3"
          >
            <p className="truncate text-[13px] font-medium text-neutral-900">{file.fileName}</p>
            <ul className="mt-1 space-y-1 text-xs text-red-800">
              {blockedGuidance(file).map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={props.onClose}
          className="press rounded-md border border-neutral-200 bg-white px-3 py-1.5 text-[13px] font-medium text-neutral-700 transition-[background-color,transform] duration-150 hover:bg-neutral-50"
        >
          Cerrar
        </button>
        <button
          type="button"
          onClick={props.onRetry}
          className="press rounded-md bg-neutral-900 px-3.5 py-1.5 text-[13px] font-medium text-white transition-[background-color,transform] duration-150 hover:bg-neutral-800"
        >
          Elegir otros archivos
        </button>
      </div>
    </div>
  );
}
