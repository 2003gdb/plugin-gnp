'use client';

// One button for every insurer: pick files, see one list, save. Files go one request at a time.
import { useEffect, useRef, type JSX, type RefObject } from 'react';
import { useRouter } from 'next/navigation';
import { activateDrawer } from '../drawer-focus';
import { CloseIcon, IconButton } from '../icons';
import { ReviewView } from './review-view';
import { UploadDropzone } from './upload-dropzone';
import { ProgressView, ResultView } from './upload-result-views';
import { useUploadFlow, type UploadFlow } from './use-upload-flow';

function useUploadDialog(): RefObject<HTMLDialogElement | null> {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = ref.current;
    if (element === null) return;
    const previous = document.activeElement;
    return activateDrawer(element, () => {
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus();
    });
  }, []);
  return ref;
}

export function CarrierUploadModal({
  onClose,
  onDataChanged,
}: {
  readonly onClose: () => void;
  readonly onDataChanged: () => void;
}): JSX.Element {
  const router = useRouter();
  const dialog = useUploadDialog();
  const flow = useUploadFlow(() => {
    onDataChanged();
    router.refresh();
  }, onClose);

  return (
    <dialog
      ref={dialog}
      aria-labelledby="carrier-upload-title"
      aria-modal="true"
      onCancel={(event) => {
        event.preventDefault();
        if (!flow.busy) flow.finish();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget && !flow.busy) flow.finish();
      }}
      className="scrim-in fixed inset-0 m-auto max-h-[min(85dvh,640px)] w-[min(520px,calc(100vw-2rem))] overflow-hidden rounded-xl border border-neutral-200/80 bg-white p-0 shadow-xl backdrop:bg-neutral-900/15"
    >
      <div className="flex max-h-[min(85dvh,640px)] flex-col">
        <header className="flex items-center justify-between gap-3 border-b border-neutral-200/75 px-5 py-3.5">
          <h3 id="carrier-upload-title" className="text-[15px] font-semibold text-neutral-900">
            Subir reportes de cartera
          </h3>
          <IconButton label="Cerrar" disabled={flow.busy} onClick={flow.finish}>
            <CloseIcon />
          </IconButton>
        </header>
        <div className="overflow-y-auto p-5">
          <ModalBody flow={flow} />
        </div>
      </div>
    </dialog>
  );
}

function ModalBody({ flow }: { readonly flow: UploadFlow }): JSX.Element {
  const { state } = flow;
  switch (state.phase) {
    case 'idle':
      return (
        <UploadDropzone
          busy={false}
          error={state.error}
          onFiles={(files) => {
            void flow.review(files);
          }}
        />
      );
    case 'working':
      return <ProgressView step={state.step} done={state.done} total={state.total} />;
    case 'review':
      return (
        <ReviewView
          items={state.items}
          onCancel={flow.reset}
          onSave={() => {
            void flow.save();
          }}
        />
      );
    case 'done':
      return (
        <ResultView
          results={state.results}
          rollingBack={state.rollingBack}
          rolledBack={state.rolledBack}
          rollbackError={state.rollbackError}
          onUndo={() => {
            void flow.undo();
          }}
          onDone={flow.finish}
        />
      );
  }
}
