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
