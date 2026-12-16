import type { JSX } from 'react';
import { UploadIcon } from '../icons';

export function UploadButton({ onOpen }: { readonly onOpen: () => void }): JSX.Element {
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-haspopup="dialog"
      className="press inline-flex items-center gap-1.5 rounded-md border border-neutral-200 bg-white px-2.5 py-1.5 text-sm font-medium whitespace-nowrap text-neutral-800 hover:bg-neutral-50"
    >
      <UploadIcon />
      Subir reportes
    </button>
  );
}
