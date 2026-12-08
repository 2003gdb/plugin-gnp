import { useEffect, useRef, type RefObject } from 'react';

interface ModalSurface {
  readonly open: boolean;
  showModal(): void;
  close(): void;
}
/** Native modal semantics trap focus; return it only after closing the owned dialog. */
export function activateDrawer(dialog: ModalSurface, returnFocus: () => void): () => void {
  if (!dialog.open) dialog.showModal();
  return () => {
    if (dialog.open) dialog.close();
    returnFocus();
  };
}

/** Opens the side panel's <dialog> as a modal on mount; on unmount, focus goes back where it was. */
export function useModalDialog(): RefObject<HTMLDialogElement | null> {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    if (element === null) return;
    const previous = document.activeElement;
    return activateDrawer(element, () => {
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus();
    });
  }, []);
  return dialog;
}
