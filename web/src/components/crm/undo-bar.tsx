'use client';

// Shown for a few seconds after something is removed in Ajustes: it comes back with "Deshacer".
import type { JSX } from 'react';

export const UNDO_MS = 6000;

export function UndoBar({ message, onUndo }: { message: string; onUndo: () => void }): JSX.Element {
  return (
    <div
      role="status"
      className="fixed bottom-6 left-1/2 z-40 flex -translate-x-1/2 items-center gap-4 rounded-lg bg-neutral-900 px-4 py-2.5 text-sm text-white shadow-lg"
    >
      {message}
      <button
        type="button"
        onClick={onUndo}
        className="font-medium underline underline-offset-2 hover:text-neutral-300"
      >
        Deshacer
      </button>
    </div>
  );
}
