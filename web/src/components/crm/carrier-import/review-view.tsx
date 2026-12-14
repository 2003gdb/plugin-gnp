'use client';

// One list for the whole batch: what each file is, what is wrong with it, and one Guardar.
import type { JSX } from 'react';
import { CheckCircleIcon, WarningIcon, XCircleIcon } from '../icons';
import { RichLine } from './rich-line';
import { fieldLabel, missingReportNotices, type FileInspection } from './types';
import type { ReviewItem } from './use-upload-flow';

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

function itemTone(item: ReviewItem): {
  box: string;
  icon: JSX.Element;
  color: string;
  text: string;
} {
  if (item.blocked) {
    return {
      box: 'border-red-200/80 bg-red-50/50',
      icon: <XCircleIcon />,
      color: 'text-red-600',
      text: 'text-red-800',
    };
  }
  if (item.lines.length > 0) {
    return {
      box: 'border-amber-200/80 bg-amber-50/50',
      icon: <WarningIcon />,
      color: 'text-amber-600',
      text: 'text-neutral-700',
    };
  }
  return {
    box: 'border-neutral-200/80 bg-white',
    icon: <CheckCircleIcon />,
    color: 'text-emerald-600',
    text: 'text-neutral-700',
  };
}

function detectedLabel(inspection: FileInspection | null): string | null {
  const label = inspection?.carrierLabel ?? null;
  const title = inspection?.reportTitle ?? null;
  return label !== null && title !== null ? `${label} · ${title}` : null;
}

function ItemCard({ item }: { readonly item: ReviewItem }): JSX.Element {
  const { inspection, lines } = item;
  const tone = itemTone(item);
  const detected = detectedLabel(inspection);
  return (
    <li className={`rounded-xl border px-3.5 py-3 ${tone.box}`}>
      <div className="flex items-start gap-2">
        <span className={tone.color}>{tone.icon}</span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] font-medium text-neutral-900">{item.file.name}</p>
          {detected !== null ? <p className="text-xs text-neutral-500">{detected}</p> : null}
        </div>
      </div>
      {lines.length > 0 ? (
        <ul className={`mt-1.5 space-y-1 pl-6 text-xs ${tone.text}`}>
          {lines.map((line) => (
            <li key={line}>
              <RichLine text={line} />
            </li>
          ))}
        </ul>
      ) : null}
      {inspection !== null ? <MappingTable file={inspection} /> : null}
    </li>
  );
}

export function ReviewView(props: {
  readonly items: readonly ReviewItem[];
  readonly onCancel: () => void;
  readonly onSave: () => void;
}): JSX.Element {
  const ready = props.items.filter((item) => !item.blocked);
  const notices = missingReportNotices(
    props.items.flatMap((item) => (item.inspection !== null ? [item.inspection] : [])),
  );
  return (
    <div className="space-y-4">
      <ul className="space-y-2.5">
        {props.items.map((item) => (
          <ItemCard
            key={`${item.file.name}:${String(item.file.size)}:${String(item.file.lastModified)}`}
            item={item}
          />
        ))}
      </ul>
      {ready.length > 0 && notices.length > 0 ? (
        <ul className="space-y-1 text-xs text-amber-800">
          {notices.map((line) => (
            <li key={line} className="flex items-start gap-1.5">
              <WarningIcon />
              <span>
                <RichLine text={line} />
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={props.onCancel}
          className="press rounded-md border border-neutral-200 bg-white px-3 py-1.5 text-[13px] font-medium text-neutral-700 transition-[background-color,transform] duration-150 hover:bg-neutral-50"
        >
          {ready.length > 0 ? 'Cancelar' : 'Elegir otros archivos'}
        </button>
        {ready.length > 0 ? (
          <button
            type="button"
            onClick={props.onSave}
            className="press rounded-md bg-neutral-900 px-3.5 py-1.5 text-[13px] font-medium text-white transition-[background-color,transform] duration-150 hover:bg-neutral-800"
          >
            Guardar
          </button>
        ) : null}
      </div>
    </div>
  );
}
