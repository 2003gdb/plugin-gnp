'use client';

// "+ Nuevo cliente" and existing-client uploads: documents first (or by hand), then the review,
// then one save. Closing the dialog drops the draft and OCR worker without uploading anything;
// confirming uploads the originals privately and saves everything together.
import { useRef, useState, type JSX, type ReactNode } from 'react';
import {
  cleanupUploadedDocumentsAction,
  createClientAction,
  prepareDocumentUploadsAction,
} from '@/app/(app)/clientes/new-client-actions';
import {
  CLIENT_DOCUMENTS_BUCKET,
  isAllowedDocumentMime,
  sanitizeDocumentName,
  type DocumentUploadRequest,
  type UploadedDocument,
} from '@/lib/crm/client-documents';
import { parseNewClient, type ExistingClient } from '@/lib/crm/new-client';
import { listPaths } from '@/lib/crm/list-query';
import type { Portfolio } from '@/lib/crm/portfolio-types';
import { createClient } from '@/lib/supabase/client';
import { createClientCache } from '../client-cache';
import { Button } from '../controls/button';
import { ChevronIcon, CloseIcon, IconButton } from '../icons';
import { useModalDialog } from '../drawer-focus';
import { lookupQuery } from './draft';
import { DocumentStep } from './document-step';
import { ReviewStep } from './review-step';
import { useClientDraft, type ClientDraft } from './use-client-draft';
import { useDocumentReader, type SelectedDocument } from './use-document-reader';
import { useExistingClients } from './use-existing-clients';

interface Props {
  viewAs: string | undefined;
  portfolio?: Portfolio | undefined;
  policyOnly?: boolean | undefined;
  onClose: () => void;
  onCreated: (id: string) => void;
}

async function uploadOriginals(
  files: readonly SelectedDocument[],
  viewAs: string | undefined,
): Promise<{ ok: true; documents: UploadedDocument[] } | { ok: false; error: string }> {
  if (files.length === 0) return { ok: true, documents: [] };
  const requests: DocumentUploadRequest[] = [];
  for (const item of files) {
    if (!isAllowedDocumentMime(item.file.type)) {
      return { ok: false, error: 'Alguno de los archivos no tiene un formato permitido.' };
    }
    requests.push({
      kind: item.slot,
      name: sanitizeDocumentName(item.file.name),
      mime: item.file.type,
      size: item.file.size,
    });
  }
  const prepared = await prepareDocumentUploadsAction(requests, viewAs);
  if (!prepared.ok) return prepared;
  if (prepared.uploads.length !== files.length) {
    return { ok: false, error: 'No se pudo preparar la subida de archivos. Intenta de nuevo.' };
  }
  const storage = createClient().storage.from(CLIENT_DOCUMENTS_BUCKET);
  const uploadedPaths: string[] = [];
  const documents: UploadedDocument[] = [];
  for (const [index, item] of files.entries()) {
    const target = prepared.uploads[index];
    const req = requests[index];
    if (target === undefined || req === undefined) continue;
    const { error } = await storage.uploadToSignedUrl(target.path, target.token, item.file, {
      contentType: req.mime,
    });
    if (error !== null) {
      await cleanupUploadedDocumentsAction(uploadedPaths, viewAs).catch(() => undefined);
      return {
        ok: false,
        error: 'No se pudieron subir los archivos originales. Revisa tu conexión e intenta de nuevo.',
      };
    }
    uploadedPaths.push(target.path);
    documents.push({ ...req, path: target.path });
  }
  return { ok: true, documents };
}

function useSave(
  props: Props,
  draft: ClientDraft,
  files: readonly SelectedDocument[],
): {
  saving: boolean;
  error: string | undefined;
  save: () => Promise<void>;
} {
  const inFlight = useRef(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  async function save(): Promise<void> {
    if (inFlight.current) return;
    const local = parseNewClient(draft.state.draft);
    if (!local.ok) {
      setError(local.error);
      return;
    }
    inFlight.current = true;
    setSaving(true);
    setError(undefined);
    try {
      const uploaded = await uploadOriginals(files, props.viewAs);
      if (!uploaded.ok) {
        setError(uploaded.error);
        return;
      }
      const payload =
        uploaded.documents.length === 0
          ? draft.state.draft
          : { ...draft.state.draft, documents: uploaded.documents };
      const result = await createClientAction(payload, props.viewAs);
      if (result.ok) props.onCreated(result.id);
      else setError(result.error);
    } catch {
      setError('No se pudo guardar. Revisa tu conexión e intenta de nuevo.');
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }
  return { saving, error, save };
}

export function NewClientDialog(props: Props): JSX.Element {
  const [step, setStep] = useState<'documentos' | 'revision'>('documentos');
  const [portfolio, setPortfolio] = useState(props.portfolio);
  const [existing, setExisting] = useState<ExistingClient | undefined>(() =>
    props.portfolio === undefined ? undefined : {
      id: props.portfolio.person.id, name: props.portfolio.person.name, reason: '',
    },
  );
  const [loadingMatch, setLoadingMatch] = useState(false);
  const [matchError, setMatchError] = useState<string>();
  const draft = useClientDraft(props.portfolio);
  const reader = useDocumentReader(draft.readDocument);
  async function selectExisting(client: ExistingClient | undefined): Promise<void> {
    setMatchError(undefined);
    if (client === undefined) {
      draft.setExisting(undefined);
      setPortfolio(undefined);
      setExisting(undefined);
      return;
    }
    setLoadingMatch(true);
    try {
      const api = listPaths(props.viewAs).api;
      const detail = await createClientCache(api, fetch, api).load(client.id);
      if (detail.portfolio === null) throw new Error();
      draft.setExisting(client.id, detail.portfolio);
      setPortfolio(detail.portfolio);
      setExisting(client);
    } catch {
      setMatchError('No se pudo abrir la ficha. Vuelve a seleccionar al cliente.');
    } finally {
      setLoadingMatch(false);
    }
  }
  const saver = useSave(props, draft, reader.files);
  const matches = useExistingClients(lookupQuery(draft.state.draft), {
    enabled: step === 'revision' && existing === undefined,
    saving: saver.saving,
    viewAs: props.viewAs,
  });
  const review = (): void => {
    setStep('revision');
  };
  return (
    <DialogFrame
      title={props.portfolio === undefined ? 'Nuevo cliente' : props.policyOnly === true ? 'Subir póliza' : 'Subir documentos'}
      saving={saver.saving} onClose={props.onClose}
    >
      {step === 'documentos' ? (
        <DocumentStep
          policyOnly={props.policyOnly}
          files={reader.files}
          onRemove={reader.remove}
          slots={reader.slots}
          busy={reader.busy}
          onFiles={reader.read}
          onManual={review}
          onNext={review}
        />
      ) : (
        <>
          <BackToDocuments
            disabled={saver.saving}
            onBack={() => {
              setStep('documentos');
            }}
          />
          <fieldset disabled={loadingMatch || saver.saving} className="min-w-0">
          <ReviewStep
            state={draft.state}
            matches={matches}
            existing={existing}
            portfolio={portfolio}
            uploadedSlots={reader.files.map((item) => item.slot)}
            policyOnly={props.policyOnly}
            fixedExisting={props.portfolio !== undefined}
            onSelectVehicle={draft.selectVehicle}
            error={matchError ?? saver.error}
            saving={saver.saving}
            onEdit={draft.edit}
            onPhone={draft.setPhone}
            onAddPolicy={draft.addPolicy}
            onExisting={(client) => void selectExisting(client)}
            onConfirm={() => void saver.save()}
          />
          </fieldset>
        </>
      )}
    </DialogFrame>
  );
}

/** Back to the photos: what was read or typed stays in the draft. */
function BackToDocuments(props: { disabled: boolean; onBack: () => void }): JSX.Element {
  return (
    <div className="pb-1">
      <Button
        variant="ghost"
        size="sm"
        disabled={props.disabled}
        icon={
          <span className="rotate-180">
            <ChevronIcon />
          </span>
        }
        onClick={props.onBack}
      >
        Documentos
      </Button>
    </div>
  );
}

/** The side panel, like the client card; Esc closes it unless it is saving. */
function DialogFrame(props: {
  saving: boolean;
  onClose: () => void;
  children: ReactNode;
  title: string;
}): JSX.Element {
  const dialog = useModalDialog();
  return (
    <dialog
      ref={dialog}
      aria-labelledby="new-client-title"
      aria-modal="true"
      onCancel={(event) => {
        event.stopPropagation();
        event.preventDefault();
        if (!props.saving) props.onClose();
      }}
      className="panel-in fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-dvh w-full max-w-none border-0 bg-white p-0 shadow-[-12px_0_40px_rgba(0,0,0,0.08)] backdrop:bg-neutral-900/15 sm:inset-y-2 sm:right-2 sm:h-[calc(100dvh-1rem)] sm:w-[min(640px,calc(100vw-2rem))] sm:rounded-xl sm:border sm:border-neutral-200/80"
    >
      <div className="flex h-full flex-col">
        <header className="flex items-center gap-3 px-5 pt-5 pb-3">
          <h2 id="new-client-title" className="flex-1 text-[19px] font-semibold">
            {props.title}
          </h2>
          <IconButton label="Cerrar" disabled={props.saving} onClick={props.onClose}>
            <CloseIcon />
          </IconButton>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto px-5">{props.children}</div>
      </div>
    </dialog>
  );
}
