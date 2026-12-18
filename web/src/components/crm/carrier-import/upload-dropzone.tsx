import type { JSX } from 'react';
import { FileDropzone } from '../controls/file-dropzone';

export function ReportFilePicker({
  append = false,
  onChooseFiles,
  onFiles,
}: {
  readonly append?: boolean;
  readonly onChooseFiles: () => void;
  readonly onFiles: (files: File[]) => void;
}): JSX.Element {
  return (
    <FileDropzone
      label={append ? 'Agregar archivos' : 'Elegir archivos'}
      hint={
        append ? (
          <>
            Selecciona varios a la vez<span className="hidden sm:inline"> o arrástralos aquí</span>
          </>
        ) : (
          <>
            <span className="hidden sm:inline">O arrástralos aquí · </span>CSV, XLS o XLSX
          </>
        )
      }
      onChooseFiles={onChooseFiles}
      onFiles={onFiles}
    />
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
