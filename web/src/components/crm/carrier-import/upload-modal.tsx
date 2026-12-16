'use client';

import { useEffect, useRef, type JSX } from 'react';
import { useRouter } from 'next/navigation';
import type { UploadFreshness } from '@/lib/crm/attention-queue-types';
import { MEXICO_TIME_ZONE } from '@/lib/crm/carrier-status';
import { useModalDialog } from '../drawer-focus';
import { CloseIcon, DownloadIcon, IconButton } from '../icons';
import { ReviewView } from './review-view';
import { UploadDropzone } from './upload-dropzone';
import { ProgressView, ResultView } from './upload-result-views';
import { isReadyToSave, useUploadFlow, type UploadFlow } from './use-upload-flow';

const TITLES = {
  idle: 'Subir reportes',
  review: 'Revisa tus reportes',
  working: 'Subir reportes',
  done: 'Resultado de la carga',
};

const lastUploadDate = new Intl.DateTimeFormat('es-MX', {
  timeZone: MEXICO_TIME_ZONE,
  dateStyle: 'medium',
});

export function CarrierUploadModal({
  freshness,
  onClose,
  onDataChanged,
}: {
  readonly freshness: UploadFreshness;
  readonly onClose: () => void;
  readonly onDataChanged: () => void;
}): JSX.Element {
  const router = useRouter();
  const dialog = useModalDialog();
  const input = useRef<HTMLInputElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const flow = useUploadFlow(() => {
    onDataChanged();
    router.refresh();
  }, onClose);
  const { phase } = flow.state;

  useEffect(() => {
    title.current?.focus();
  }, [phase]);

  function chooseFiles(): void {
    input.current?.click();
  }

  function addFiles(files: File[]): void {
    if (files.length > 0) void flow.review(files);
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby="carrier-upload-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!flow.busy) flow.finish();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget && !flow.busy) flow.finish();
      }}
      className="scrim-in fixed inset-0 m-auto w-[min(500px,calc(100vw-1.5rem))] max-w-none overflow-hidden rounded-xl border border-neutral-200 bg-white p-0 text-neutral-900 shadow-xl backdrop:bg-neutral-900/20"
    >
      <div className="flex max-h-[min(86dvh,680px)] flex-col">
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-neutral-200 px-4 py-3 sm:px-5">
          <h3
            ref={title}
            tabIndex={-1}
            id="carrier-upload-title"
            className="text-base font-semibold focus:outline-none"
          >
            {TITLES[phase]}
          </h3>
          <IconButton label="Cerrar" disabled={flow.busy} onClick={flow.finish}>
            <CloseIcon />
          </IconButton>
        </header>
        <div className="min-h-0 overflow-y-auto overscroll-contain px-4 py-4 sm:px-5">
          <ModalBody
            flow={flow}
            freshness={freshness}
            onChooseFiles={chooseFiles}
            onFiles={addFiles}
          />
        </div>
        {phase !== 'working' && phase !== 'done' ? <UploadFooter flow={flow} /> : null}
        <input
          ref={input}
          type="file"
          aria-label="Archivos de reportes"
          multiple
          accept=".csv,.xlsx,.xls"
          hidden
          onChange={(event) => {
            const files = Array.from(event.currentTarget.files ?? []);
            event.currentTarget.value = '';
            addFiles(files);
          }}
        />
      </div>
    </dialog>
  );
}

function UploadFooter({ flow }: { readonly flow: UploadFlow }): JSX.Element {
  const ready =
    flow.state.phase === 'review' ? flow.state.items.filter(isReadyToSave).length : 0;
  return (
    <footer className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-neutral-200 px-4 py-3 sm:px-5">
      <a
        href="/guias/guia-subir-reportes.pdf"
        download
        className="inline-flex min-h-8 items-center gap-1.5 rounded-sm text-xs font-medium text-neutral-600 underline decoration-neutral-300 underline-offset-4 hover:text-neutral-900"
      >
        <DownloadIcon />
        Descargar guía
      </a>
      {ready > 0 ? (
        <button
          type="button"
          onClick={() => {
            void flow.save();
          }}
          className="press ml-auto rounded-md bg-neutral-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-neutral-800"
        >
          {ready === 1 ? 'Guardar 1 reporte' : `Guardar ${String(ready)} reportes`}
        </button>
      ) : null}
    </footer>
  );
}

function ModalBody({
  flow,
  freshness,
  onChooseFiles,
  onFiles,
}: {
  readonly flow: UploadFlow;
  readonly freshness: UploadFreshness;
  readonly onChooseFiles: () => void;
  readonly onFiles: (files: File[]) => void;
}): JSX.Element {
  const { state } = flow;
  switch (state.phase) {
    case 'idle':
      return (
        <div className="space-y-3">
          <UploadDropzone error={state.error} onChooseFiles={onChooseFiles} onFiles={onFiles} />
          {freshness.lastUploadAt !== null ? (
            <p className="text-xs text-neutral-600">
              Última carga el {lastUploadDate.format(new Date(freshness.lastUploadAt))}
            </p>
          ) : null}
        </div>
      );
    case 'working':
      return <ProgressView step={state.step} done={state.done} total={state.total} />;
    case 'review':
      return (
        <ReviewView
          items={state.items}
          checklist={freshness.reportChecklist}
          error={state.error}
          onChooseFiles={onChooseFiles}
          onFiles={onFiles}
          onRemove={flow.remove}
          onReviewChange={flow.updateReview}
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
