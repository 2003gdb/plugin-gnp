import { useState, type JSX, type ReactNode } from 'react';
import { UploadIcon } from '../icons';

export function FileDropzone(props: {
  label: string;
  hint: ReactNode;
  disabled?: boolean;
  onChooseFiles: () => void;
  onFiles: (files: File[]) => void;
}): JSX.Element {
  const draggingBorder = 'border-neutral-600 bg-neutral-100';
  const restingBorder = 'border-neutral-300 bg-neutral-50 hover:border-neutral-400';
  const [dragging, setDragging] = useState(false);
  const disabled = props.disabled === true;

  return (
    <button
      type="button"
      aria-disabled={disabled || undefined}
      onClick={() => {
        if (!disabled) props.onChooseFiles();
      }}
      onDragOver={(event) => {
        event.preventDefault();
        setDragging(!disabled);
        if (disabled) event.dataTransfer.dropEffect = 'none';
      }}
      onDragLeave={(event) => {
        const target = event.relatedTarget;
        if (!(target instanceof Node) || !event.currentTarget.contains(target)) setDragging(false);
      }}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        if (disabled) return;
        const files = Array.from(event.dataTransfer.files);
        if (files.length > 0) props.onFiles(files);
      }}
      className={`flex w-full flex-col items-center gap-1 rounded-lg border border-dashed px-4 py-8 text-center transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-700 aria-disabled:cursor-wait aria-disabled:opacity-60 ${dragging && !disabled ? draggingBorder : restingBorder}`}
    >
      <span className="mb-2 text-neutral-700">
        <UploadIcon />
      </span>
      <span className="text-sm font-semibold text-neutral-900">{props.label}</span>
      <span className="text-xs text-neutral-600">{props.hint}</span>
    </button>
  );
}
