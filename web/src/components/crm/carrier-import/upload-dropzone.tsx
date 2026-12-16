import { useState, type JSX } from 'react';
import { UploadIcon } from '../icons';

export function ReportFilePicker({
  append = false,
  onChooseFiles,
  onFiles,
}: {
  readonly append?: boolean;
  readonly onChooseFiles: () => void;
  readonly onFiles: (files: File[]) => void;
}): JSX.Element {
  const [dragging, setDragging] = useState(false);
  const border = dragging
    ? 'border-neutral-600 bg-neutral-100'
    : 'border-neutral-300 bg-neutral-50 hover:border-neutral-400';

  return (
    <button
      type="button"
      onClick={onChooseFiles}
      onDragOver={(event) => {
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => {
        setDragging(false);
      }}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        const dropped = Array.from(event.dataTransfer.files);
        if (dropped.length > 0) onFiles(dropped);
      }}
      className={`flex w-full flex-col items-center gap-1 rounded-lg border border-dashed px-4 py-8 text-center transition-colors duration-150 ${border}`}
    >
      <span className="mb-2 text-neutral-700">
        <UploadIcon />
      </span>
      <span className="text-sm font-semibold text-neutral-900">
        {append ? 'Agregar archivos' : 'Elegir archivos'}
      </span>
      <span className="text-xs text-neutral-600">
        {append ? (
          <>
            Selecciona varios a la vez<span className="hidden sm:inline"> o arrástralos aquí</span>
          </>
        ) : (
          <>
            <span className="hidden sm:inline">O arrástralos aquí · </span>CSV, XLS o XLSX
          </>
        )}
      </span>
    </button>
  );
}

export function UploadDropzone({
  error,
  onChooseFiles,
  onFiles,
}: {
  readonly error: string | null;
  readonly onChooseFiles: () => void;
  readonly onFiles: (files: File[]) => void;
}): JSX.Element {
  return (
    <div className="space-y-3">
      <p className="text-sm text-neutral-600">
        Elige los archivos que descargaste del portal de la aseguradora.
      </p>
      <ReportFilePicker onChooseFiles={onChooseFiles} onFiles={onFiles} />
      {error !== null ? (
        <p role="alert" className="text-xs text-red-700">
          {error}
        </p>
      ) : null}
    </div>
  );
}
