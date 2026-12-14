'use client';

// State machine of the upload modal. Files travel one request at a time (preview, then save)
// so each body stays small; the agent still sees one list and one Guardar action.
import { useState } from 'react';
import { rollbackCarrierUploadsAction } from '@/app/(app)/clientes/carrier-actions';
import {
  applyOrder,
  buildConfirmedMappingsPayload,
  parseUploadError,
  uploadResponseSchema,
  type ApplyCounts,
  type FileInspection,
  type UploadApiResponse,
} from './types';

export const MAX_FILES_PER_UPLOAD = 20;
const SAVE_ERROR = 'No se pudo guardar. Intenta de nuevo.';
const NETWORK_ERROR = 'No pudimos conectar. Revisa tu conexión e intenta de nuevo.';

export interface ReviewItem {
  readonly file: File;
  readonly inspection: FileInspection | null;
  /** Lines shown under the file: errors when blocked, warnings otherwise. */
  readonly lines: readonly string[];
  readonly blocked: boolean;
}

export interface SaveResult {
  readonly name: string;
  readonly status: 'saved' | 'already' | 'failed';
  readonly uploadId?: string;
  readonly counts?: ApplyCounts;
  readonly message?: string;
}

export interface RolledBack {
  readonly deletedPolicies: number;
  readonly deletedContacts: number;
}

export type ModalState =
  | { readonly phase: 'idle'; readonly error: string | null }
  | {
      readonly phase: 'working';
      readonly step: 'review' | 'save';
      readonly done: number;
      readonly total: number;
    }
  | { readonly phase: 'review'; readonly items: readonly ReviewItem[] }
  | {
      readonly phase: 'done';
      readonly results: readonly SaveResult[];
      readonly rollingBack: boolean;
      readonly rolledBack: RolledBack | null;
      readonly rollbackError: string | null;
    };

type Sent =
  | { readonly ok: true; readonly data: UploadApiResponse }
  | { readonly ok: false; readonly message: string };

async function sendFile(
  file: File,
  confirm?: { readonly inspection: FileInspection },
): Promise<Sent> {
  const formData = new FormData();
  formData.append('files', file);
  if (confirm !== undefined) {
    formData.set('confirmGuardrails', 'true');
    formData.set('confirmStage', 'true');
    formData.set(
      'confirmedMappings',
      JSON.stringify(buildConfirmedMappingsPayload([confirm.inspection])),
    );
  }
  try {
    const response = await fetch('/api/clientes/importar', { method: 'POST', body: formData });
    const json: unknown = await response.json().catch(() => ({}));
    const parsed = uploadResponseSchema.safeParse(json);
    if (!response.ok || !parsed.success) return { ok: false, message: parseUploadError(json) };
    return { ok: true, data: parsed.data };
  } catch {
    return { ok: false, message: NETWORK_ERROR };
  }
}

async function reviewFile(file: File): Promise<ReviewItem> {
  const sent = await sendFile(file);
  if (!sent.ok) return { file, inspection: null, lines: [sent.message], blocked: true };
  const { data } = sent;
  if (data.stage === 'needs_confirmation' || data.stage === 'blocked') {
    const inspection = data.files[0] ?? null;
    return {
      file,
      inspection,
      lines: inspection?.guidance ?? [],
      blocked: data.stage === 'blocked' || inspection === null,
    };
  }
  const message = data.stage === 'error' ? data.error : SAVE_ERROR;
  return { file, inspection: null, lines: [message], blocked: true };
}

async function saveFile(item: ReviewItem): Promise<SaveResult> {
  const name = item.file.name;
  if (item.inspection === null) return { name, status: 'failed', message: SAVE_ERROR };
  const sent = await sendFile(item.file, { inspection: item.inspection });
  if (!sent.ok) return { name, status: 'failed', message: sent.message };
  const { data } = sent;
  if (data.stage === 'applied') {
    return data.alreadyImported
      ? { name, status: 'already', uploadId: data.uploadId }
      : { name, status: 'saved', uploadId: data.uploadId, counts: data.counts };
  }
  return { name, status: 'failed', message: data.stage === 'error' ? data.error : SAVE_ERROR };
}

export interface UploadFlow {
  readonly state: ModalState;
  readonly busy: boolean;
  readonly review: (files: File[]) => Promise<void>;
  readonly save: () => Promise<void>;
  readonly undo: () => Promise<void>;
  readonly finish: () => void;
  readonly reset: () => void;
}

export function useUploadFlow(onDoneRefresh: () => void, onClose: () => void): UploadFlow {
  const [state, setState] = useState<ModalState>({ phase: 'idle', error: null });
  const busy = state.phase === 'working' || (state.phase === 'done' && state.rollingBack);

  async function review(files: File[]): Promise<void> {
    if (files.length > MAX_FILES_PER_UPLOAD) {
      setState({
        phase: 'idle',
        error: `Puedes subir hasta ${String(MAX_FILES_PER_UPLOAD)} archivos a la vez.`,
      });
      return;
    }
    const items: ReviewItem[] = [];
    for (const file of files) {
      setState({ phase: 'working', step: 'review', done: items.length, total: files.length });
      items.push(await reviewFile(file));
    }
    setState({ phase: 'review', items });
  }

  async function save(): Promise<void> {
    if (state.phase !== 'review') return;
    const ready = state.items
      .filter((item) => !item.blocked)
      .sort(
        (a, b) =>
          applyOrder(a.inspection?.reportKind ?? null) -
          applyOrder(b.inspection?.reportKind ?? null),
      );
    const results: SaveResult[] = [];
    for (const item of ready) {
      setState({ phase: 'working', step: 'save', done: results.length, total: ready.length });
      results.push(await saveFile(item));
    }
    setState({ phase: 'done', results, rollingBack: false, rolledBack: null, rollbackError: null });
  }

  async function undo(): Promise<void> {
    if (state.phase !== 'done') return;
    const ids = state.results.flatMap((r) =>
      r.status === 'saved' && r.uploadId !== undefined ? [r.uploadId] : [],
    );
    if (ids.length === 0) return;
    setState({ ...state, rollingBack: true, rollbackError: null });
    try {
      const result = await rollbackCarrierUploadsAction(ids);
      setState(
        result.ok
          ? {
              ...state,
              rollingBack: false,
              rolledBack: {
                deletedPolicies: result.deletedPolicies,
                deletedContacts: result.deletedContacts,
              },
            }
          : { ...state, rollingBack: false, rollbackError: result.error },
      );
    } catch {
      setState({
        ...state,
        rollingBack: false,
        rollbackError: 'No se pudo deshacer la carga. Intenta de nuevo.',
      });
    }
  }

  function finish(): void {
    if (state.phase === 'done' && state.results.some((r) => r.status === 'saved')) onDoneRefresh();
    onClose();
  }

  return {
    state,
    busy,
    review,
    save,
    undo,
    finish,
    reset: () => {
      setState({ phase: 'idle', error: null });
    },
  };
}
