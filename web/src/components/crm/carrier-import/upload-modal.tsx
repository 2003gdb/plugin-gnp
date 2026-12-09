'use client';

// Preview CSV/XLSX reports before storing observations for review.
import { useEffect, useRef, useState, type JSX, type RefObject } from 'react';
import { useRouter } from 'next/navigation';
import { rollbackCarrierUploadsAction } from '@/app/(app)/clientes/carrier-actions';
import { activateDrawer } from '../drawer-focus';
import { CloseIcon, IconButton } from '../icons';
import {
  buildConfirmedMappingsPayload,
  parseUploadError,
  uploadResponseSchema,
  type FileInspection,
  type UploadApiResponse,
  type UploadSummary,
} from './types';
import { UploadDropzone } from './upload-dropzone';
import { StagedView, BlockedView, NeedsConfirmationView } from './upload-result-views';

type ModalState =
  | { readonly phase: 'idle'; readonly error: string | null }
  | { readonly phase: 'uploading' }
  | {
      readonly phase: 'needs_confirmation';
      readonly files: readonly FileInspection[];
      readonly pendingFiles: readonly File[];
      readonly submitting: boolean;
    }
  | { readonly phase: 'blocked'; readonly files: readonly FileInspection[] }
  | {
      readonly phase: 'staged';
      readonly uploadIds: readonly string[];
      readonly summary: UploadSummary;
      readonly rollingBack: boolean;
      readonly rolledBack: boolean;
      readonly rollbackError: string | null;
    };

function uploadFailed(error: string): ModalState {
  return { phase: 'idle', error };
}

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

function toModalState(data: UploadApiResponse, files: readonly File[]): ModalState {
  switch (data.stage) {
    case 'staged':
      return {
        phase: 'staged',
        uploadIds: data.uploadIds,
        summary: data.summary,
        rollingBack: false,
        rolledBack: false,
        rollbackError: null,
      };
    case 'needs_confirmation':
      return {
        phase: 'needs_confirmation',
        files: data.files,
        pendingFiles: files,
        submitting: false,
      };
    case 'blocked':
      return { phase: 'blocked', files: data.files };
    case 'error':
      return uploadFailed(data.error);
  }
}

async function postUpload(
  files: readonly File[],
  options?: {
    readonly confirmGuardrails?: boolean;
    readonly confirmStage?: boolean;
    readonly confirmedMappings?: Record<
      string,
      { reportKind?: string; mapping: Record<string, string> }
    >;
  },
): Promise<ModalState> {
  const formData = new FormData();
  for (const file of files) formData.append('files', file);
  if (options?.confirmGuardrails === true) formData.set('confirmGuardrails', 'true');
  if (options?.confirmStage === true) formData.set('confirmStage', 'true');
  if (options?.confirmedMappings !== undefined) {
    formData.set('confirmedMappings', JSON.stringify(options.confirmedMappings));
  }
  const response = await fetch('/api/clientes/importar', { method: 'POST', body: formData });
  const json: unknown = await response.json().catch(() => ({}));
  const parsed = uploadResponseSchema.safeParse(json);
  if (!response.ok || !parsed.success) {
    return uploadFailed(parseUploadError(json));
  }
  return toModalState(parsed.data, files);
}

function useUploadFlow(onDoneRefresh: () => void, onClose: () => void) {
  const [state, setState] = useState<ModalState>({ phase: 'idle', error: null });
  const busy =
    state.phase === 'uploading' ||
    (state.phase === 'needs_confirmation' && state.submitting) ||
    (state.phase === 'staged' && state.rollingBack);

  async function upload(files: File[]): Promise<void> {
    setState({ phase: 'uploading' });
    try {
      setState(await postUpload(files));
    } catch {
      setState(uploadFailed('No pudimos conectar. Revisa tu conexión e intenta de nuevo.'));
    }
  }

  async function confirm(): Promise<void> {
    if (state.phase !== 'needs_confirmation') return;
    setState({ ...state, submitting: true });
    try {
      const next = await postUpload(state.pendingFiles, {
        confirmGuardrails: true,
        confirmStage: true,
        confirmedMappings: buildConfirmedMappingsPayload(state.files),
      });
      setState(next);
    } catch {
      setState(uploadFailed('No pudimos guardar los archivos. Intenta de nuevo.'));
    }
  }

  async function rollback(): Promise<void> {
    if (state.phase !== 'staged' || state.uploadIds.length === 0) return;
    setState({ ...state, rollingBack: true, rollbackError: null });
    try {
      const result = await rollbackCarrierUploadsAction([...state.uploadIds]);
      if (result.ok) {
        setState({ ...state, rollingBack: false, rolledBack: true, rollbackError: null });
      } else {
        setState({ ...state, rollingBack: false, rollbackError: result.error });
      }
    } catch {
      setState({
        ...state,
        rollingBack: false,
        rollbackError: 'No se pudieron retirar los reportes.',
      });
    }
  }

  function finish(): void {
    if (state.phase === 'staged') onDoneRefresh();
    onClose();
  }

  return {
    state,
    busy,
    upload,
    confirm,
    rollback,
    finish,
    reset: () => {
      setState({ phase: 'idle', error: null });
    },
  };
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

function ModalBody({ flow }: { readonly flow: ReturnType<typeof useUploadFlow> }): JSX.Element {
  const { state } = flow;
  if (state.phase === 'idle' || state.phase === 'uploading') {
    return (
      <UploadDropzone
        busy={state.phase === 'uploading'}
        error={state.phase === 'idle' ? state.error : null}
        onFiles={(files) => {
          void flow.upload(files);
        }}
      />
    );
  }
  if (state.phase === 'needs_confirmation') {
    return (
      <NeedsConfirmationView
        files={state.files}
        busy={state.submitting}
        onCancel={flow.reset}
        onConfirm={() => {
          void flow.confirm();
        }}
      />
    );
  }
  if (state.phase === 'blocked') {
    return <BlockedView files={state.files} onRetry={flow.reset} onClose={flow.finish} />;
  }
  return (
    <StagedView
      summary={state.summary}
      canRollback={state.uploadIds.length > 0}
      rollingBack={state.rollingBack}
      rolledBack={state.rolledBack}
      rollbackError={state.rollbackError}
      onRollback={() => {
        void flow.rollback();
      }}
      onDone={flow.finish}
    />
  );
}
