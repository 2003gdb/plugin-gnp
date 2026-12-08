'use client';

// Multi-file drag-and-drop and picker surface for carrier CSV/XLSX reports.
import { useRef, useState, type DragEvent, type JSX } from 'react';

interface Props {
  readonly busy: boolean;
  readonly error: string | null;
  readonly onFiles: (files: File[]) => void;
}

function UploadIcon(): JSX.Element {
  return (
    <svg
      width={20}
      height={20}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M12 16V4" />
      <path d="m7 9 5-5 5 5" />
      <path d="M4 16v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
    </svg>
  );
}

function DropzoneCopy({ busy }: { readonly busy: boolean }): JSX.Element {
  return (
    <>
      <span className="mb-2.5 inline-flex h-10 w-10 items-center justify-center rounded-full bg-neutral-100 text-neutral-700">
        <UploadIcon />
      </span>
      <p className="text-[14px] font-medium text-neutral-900">
        {busy ? 'Procesando archivos…' : 'Arrastra tus reportes aquí o elige archivos'}
      </p>
      <p className="mt-1 max-w-sm text-xs text-neutral-500">
        Acepta varios .csv y .xlsx a la vez — por ejemplo Pendientes, Pagadas, Canceladas y
        Renovaciones de GNP, o de otra aseguradora.
      </p>
    </>
  );
}

export function UploadDropzone({ busy, error, onFiles }: Props): JSX.Element {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  function handleDrop(event: DragEvent<HTMLDivElement>): void {
    event.preventDefault();
    setDragging(false);
    if (busy) return;
    const dropped = Array.from(event.dataTransfer.files);
    if (dropped.length > 0) onFiles(dropped);
  }

  const borderClass = dragging
    ? 'border-neutral-900 bg-neutral-50'
    : 'border-neutral-300 bg-neutral-50/40 hover:border-neutral-400 hover:bg-neutral-50';

  return (
    <div className="space-y-3">
      <div
        role="button"
        tabIndex={busy ? -1 : 0}
        aria-disabled={busy}
        onClick={() => {
          if (!busy) inputRef.current?.click();
        }}
        onKeyDown={(event) => {
          if (!busy && (event.key === 'Enter' || event.key === ' ')) {
            event.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDragOver={(event) => {
          event.preventDefault();
          if (!busy) setDragging(true);
        }}
        onDragLeave={() => {
          setDragging(false);
        }}
        onDrop={handleDrop}
        className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed px-5 py-9 text-center transition-[border-color,background-color] duration-150 ${borderClass} ${busy ? 'pointer-events-none opacity-60' : ''}`}
      >
        <input
          ref={inputRef}
          type="file"
          multiple
          accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          className="hidden"
          onChange={(event) => {
            const selected = Array.from(event.target.files ?? []);
            event.target.value = '';
            if (selected.length > 0) onFiles(selected);
          }}
        />
        <DropzoneCopy busy={busy} />
      </div>
      {error !== null ? (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
          {error}
        </p>
      ) : null}
    </div>
  );
}
