import type { JSX } from 'react';
import type { ChecklistReport, ReportChecklistGroup } from '@/lib/crm/report-checklist';
import {
  CheckCircleIcon,
  ChevronIcon,
  CloseIcon,
  IconButton,
  PlusIcon,
  WarningIcon,
} from '../icons';
import { InsurerMark } from '../insurer-badge';
import { fieldLabel, reportProgress, type FileInspection, type ReportProgress } from './types';
import { ReportFilePicker } from './upload-dropzone';
import { ReportReviewFields } from './report-review-fields';
import { isReadyToSave, type ReviewDecision, type ReviewItem } from './use-upload-flow';

function MappingTable({ file }: { readonly file: FileInspection }): JSX.Element | null {
  if (file.detectionMode !== 'fallback_needs_confirmation' || file.proposedMapping.length === 0) {
    return null;
  }
  return (
    <table className="mt-2 w-full text-left text-xs">
      <thead>
        <tr className="border-b border-neutral-200 text-neutral-600">
          <th scope="col" className="py-1 font-medium">
            Campo
          </th>
          <th scope="col" className="py-1 font-medium">
            Columna detectada
          </th>
        </tr>
      </thead>
      <tbody className="divide-y divide-neutral-100 text-neutral-700">
        {file.proposedMapping.map((entry) => (
          <tr key={entry.canonicalField}>
            <td className="py-1 pr-2 font-medium">{fieldLabel(entry.canonicalField)}</td>
            <td className="py-1">{entry.matchedHeader}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function FileRow({
  item,
  onRemove,
  onReviewChange,
}: {
  readonly item: ReviewItem;
  readonly onRemove: (id: number) => void;
  readonly onReviewChange: (id: number, decision: ReviewDecision) => void;
}): JSX.Element {
  const { inspection, lines, file, blocked } = item;
  const showWarning = !isReadyToSave(item);
  return (
    <li className="flex items-start gap-2.5 py-2.5">
      <span className={blocked ? 'pt-0.5 text-red-700' : 'pt-0.5 text-neutral-600'}>
        {showWarning ? <WarningIcon /> : <CheckCircleIcon />}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium break-words text-neutral-900">
          {inspection?.reportTitle ?? file.name}
        </p>
        {inspection?.reportTitle != null ? (
          <p className="mt-0.5 text-xs break-words text-neutral-600">{file.name}</p>
        ) : null}
        {lines.length > 0 ? (
          <ul
            className={`mt-1.5 space-y-1 text-xs leading-relaxed ${blocked ? 'text-red-800' : 'text-neutral-700'}`}
          >
            {lines.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        ) : null}
        <ReportReviewFields item={item} onChange={onReviewChange} />
        {inspection !== null ? <MappingTable file={inspection} /> : null}
      </div>
      <IconButton
        label={`Quitar ${file.name}`}
        onClick={() => {
          onRemove(item.id);
        }}
      >
        <CloseIcon />
      </IconButton>
    </li>
  );
}

function AddFilesButton({
  onChooseFiles,
  single = false,
}: {
  readonly onChooseFiles: () => void;
  readonly single?: boolean;
}): JSX.Element {
  return (
    <button
      type="button"
      onClick={onChooseFiles}
      className="press inline-flex min-h-8 items-center gap-1.5 rounded-md border border-neutral-200 bg-white px-2.5 text-xs font-medium text-neutral-800 hover:bg-neutral-50"
    >
      <PlusIcon />
      {single ? 'Agregar archivo' : 'Agregar archivos'}
    </button>
  );
}

function CarrierProgress({
  label,
  progress,
}: {
  readonly label: string;
  readonly progress: ReportProgress;
}): JSX.Element {
  const { covered, total, missing, previouslySaved } = progress;
  const count = `${String(covered)} de ${String(total)} ${total === 1 ? 'reporte' : 'reportes'}`;
  const remaining =
    missing.length === 1 ? 'Falta 1 reporte' : `Faltan ${String(missing.length)} reportes`;

  return (
    <span className="block space-y-2">
      <span
        role="progressbar"
        aria-label={`Reportes de ${label}`}
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={covered}
        aria-valuetext={count}
        className="block h-1.5 overflow-hidden rounded-full bg-neutral-200"
      >
        <span
          className="block h-full rounded-full bg-neutral-800 motion-safe:transition-[width] motion-safe:duration-200"
          style={{ width: `${String((covered / total) * 100)}%` }}
        />
      </span>
      <span className="flex flex-wrap justify-between gap-x-3 gap-y-1 text-xs text-neutral-600">
        <span className="tabular-nums">
          {count}
          {previouslySaved > 0 ? ` · ${String(previouslySaved)} al día` : ''}
        </span>
        <span className="font-medium text-neutral-800">
          {missing.length === 0 ? 'Completo' : remaining}
        </span>
      </span>
    </span>
  );
}

interface CarrierReportsProps {
  readonly label: string;
  readonly progress: ReportProgress;
  readonly items: readonly ReviewItem[];
  readonly onChooseFiles: () => void;
  readonly onFiles: (files: File[]) => void;
  readonly onRemove: (id: number) => void;
  readonly onReviewChange: (id: number, decision: ReviewDecision) => void;
}

function MissingReports({
  reports,
  onChooseFiles,
  onFiles,
}: {
  readonly reports: readonly ChecklistReport[];
  readonly onChooseFiles: () => void;
  readonly onFiles: (files: File[]) => void;
}): JSX.Element | null {
  const [report] = reports;
  if (report === undefined) return null;
  if (reports.length === 1) {
    return (
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5">
        <p className="min-w-0 flex-1 basis-32 text-sm break-words text-neutral-900">
          {report.screen}
        </p>
        <AddFilesButton onChooseFiles={onChooseFiles} single />
      </div>
    );
  }
  return (
    <section className="space-y-3 py-3">
      <div>
        <h4 className="text-sm font-semibold text-neutral-900">Faltantes</h4>
        <ul className="mt-1 divide-y divide-neutral-200">
          {reports.map((missing) => (
            <li key={missing.sourceReport} className="py-1.5 text-sm break-words text-neutral-900">
              {missing.screen}
            </li>
          ))}
        </ul>
      </div>
      <ReportFilePicker append onChooseFiles={onChooseFiles} onFiles={onFiles} />
    </section>
  );
}

function needsVisibleReview(item: ReviewItem): boolean {
  return item.blocked || item.inspection?.guardrails.includes('filtered_subset_suspected') === true;
}

function CarrierReportFiles({
  progress,
  items,
  onChooseFiles,
  onFiles,
  onRemove,
  onReviewChange,
}: Omit<CarrierReportsProps, 'label'>): JSX.Element {
  const hasFilesToReview = items.some(needsVisibleReview);
  const single = progress.missing.length === 1;
  const collapseFiles = single && !hasFilesToReview;
  const selectedFiles =
    items.length > 0 ? (
      <ul className="divide-y divide-neutral-200">
        {items.map((item) => (
          <FileRow key={item.id} item={item} onRemove={onRemove} onReviewChange={onReviewChange} />
        ))}
      </ul>
    ) : null;

  return (
    <div className="divide-y divide-neutral-200 border-t border-neutral-200 px-3.5">
      {collapseFiles ? null : selectedFiles}
      <MissingReports reports={progress.missing} onChooseFiles={onChooseFiles} onFiles={onFiles} />
      {collapseFiles && selectedFiles !== null ? (
        <details className="group/selected">
          <summary className="flex w-fit cursor-pointer list-none items-center gap-1 py-2 text-xs text-neutral-600 hover:text-neutral-900 [&::-webkit-details-marker]:hidden">
            <span className="group-open/selected:rotate-90">
              <ChevronIcon />
            </span>
            {items.some((item) => item.lines.length > 0) ? 'Revisar' : 'Ver'}{' '}
            {items.length === 1 ? 'archivo agregado' : 'archivos agregados'}
          </summary>
          {selectedFiles}
        </details>
      ) : null}
    </div>
  );
}

function CarrierReports({ label, ...files }: CarrierReportsProps): JSX.Element {
  const { progress, items } = files;
  return (
    <details
      className="group rounded-lg border border-neutral-200"
      open={progress.missing.length === 1 || items.some(needsVisibleReview)}
    >
      <summary className="cursor-pointer list-none rounded-lg bg-neutral-50 px-3.5 py-3 hover:bg-neutral-100 group-open:rounded-b-none [&::-webkit-details-marker]:hidden">
        <span className="mb-2.5 flex items-center gap-2">
          <InsurerMark name={label} size={18} />
          <span className="flex-1 text-sm font-semibold text-neutral-900">{label}</span>
          <span className="text-neutral-500 motion-safe:transition-transform group-open:rotate-90">
            <ChevronIcon />
          </span>
        </span>
        <CarrierProgress label={label} progress={progress} />
      </summary>
      <CarrierReportFiles {...files} />
    </details>
  );
}

export function ReviewView({
  items,
  checklist,
  error,
  onChooseFiles,
  onFiles,
  onRemove,
  onReviewChange,
}: {
  readonly items: readonly ReviewItem[];
  readonly checklist: readonly ReportChecklistGroup[];
  readonly error: string | null;
  readonly onChooseFiles: () => void;
  readonly onFiles: (files: File[]) => void;
  readonly onRemove: (id: number) => void;
  readonly onReviewChange: (id: number, decision: ReviewDecision) => void;
}): JSX.Element {
  const ready = items.filter(isReadyToSave).map((item) => item.inspection);
  const panels = checklist.flatMap((group) => {
    const files = items.filter((item) => item.inspection?.carrier === group.carrier);
    const progress = reportProgress(group, ready);
    return files.length > 0 || (ready.length > 0 && progress.missing.length > 0)
      ? [{ ...group, files, progress }]
      : [];
  });
  panels.sort((a, b) => Number(b.files.length > 0) - Number(a.files.length > 0));
  const otherFiles = items.filter(
    (item) => !checklist.some((group) => item.inspection?.carrier === group.carrier),
  );

  return (
    <div className="space-y-3">
      {error !== null ? (
        <p role="alert" className="text-xs text-red-700">
          {error}
        </p>
      ) : null}
      {otherFiles.length > 0 ? (
        <ul className="divide-y divide-neutral-200 rounded-lg border border-neutral-200 px-3.5">
          {otherFiles.map((item) => (
            <FileRow
              key={item.id}
              item={item}
              onRemove={onRemove}
              onReviewChange={onReviewChange}
            />
          ))}
        </ul>
      ) : null}
      {panels.map(({ carrier, label, files, progress }) => (
        <CarrierReports
          key={carrier}
          label={label}
          items={files}
          progress={progress}
          onChooseFiles={onChooseFiles}
          onFiles={onFiles}
          onRemove={onRemove}
          onReviewChange={onReviewChange}
        />
      ))}
      {panels.every((panel) => panel.progress.missing.length === 0) ? (
        <AddFilesButton onChooseFiles={onChooseFiles} />
      ) : null}
    </div>
  );
}
