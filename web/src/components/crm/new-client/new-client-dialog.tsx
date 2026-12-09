'use client';

// "+ Nuevo cliente": documents first (or by hand), then the review, then one save. Closing the dialog
// drops the draft, the read text and the OCR worker; nothing is stored on the device.
import { useState, type JSX, type ReactNode } from 'react';
import { createClientAction } from '@/app/(app)/clientes/new-client-actions';
import { parseNewClient, type ExistingClient } from '@/lib/crm/new-client';
import { CloseIcon, IconButton } from '../icons';
import { useModalDialog } from '../drawer-focus';
import { lookupQuery } from './draft';
import { DocumentStep } from './document-step';
import { ReviewStep } from './review-step';
import { useClientDraft, type ClientDraft } from './use-client-draft';
import { useDocumentReader } from './use-document-reader';
import { useExistingClients } from './use-existing-clients';

interface Props {
  viewAs: string | undefined;
  onClose: () => void;
  onCreated: (id: string) => void;
}

function useSave(
  props: Props,
  draft: ClientDraft,
): {
  saving: boolean;
  error: string | undefined;
  save: () => Promise<void>;
} {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  async function save(): Promise<void> {
    const local = parseNewClient(draft.state.draft);
    if (!local.ok) {
      setError(local.error);
      return;
    }
    setSaving(true);
    setError(undefined);
    try {
      const result = await createClientAction(draft.state.draft, props.viewAs);
      if (result.ok) props.onCreated(result.id);
      else setError(result.error);
    } catch {
      setError('No se pudo guardar. Revisa tu conexión e intenta de nuevo.');
    } finally {
      setSaving(false);
    }
  }
  return { saving, error, save };
}

export function NewClientDialog(props: Props): JSX.Element {
  const [step, setStep] = useState<'documentos' | 'revision'>('documentos');
  const [existing, setExisting] = useState<ExistingClient>();
  const draft = useClientDraft();
  const reader = useDocumentReader((slot, text) =>
    slot === 'ine' ? draft.readIne(text) : draft.readPolicy(text),
  );
  const saver = useSave(props, draft);
  const matches = useExistingClients(lookupQuery(draft.state.draft), {
    enabled: step === 'revision' && existing === undefined,
    saving: saver.saving,
    viewAs: props.viewAs,
  });
  const review = (): void => {
    setStep('revision');
  };
  return (
    <DialogFrame saving={saver.saving} onClose={props.onClose}>
      {step === 'documentos' ? (
        <DocumentStep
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
          <ReviewStep
            state={draft.state}
            matches={matches}
            existing={existing}
            error={saver.error}
            saving={saver.saving}
            onEdit={draft.edit}
            onPhone={draft.setPhone}
            onAddPolicy={draft.addPolicy}
            onExisting={(client) => {
              setExisting(client);
              draft.setExisting(client?.id);
            }}
            onConfirm={() => void saver.save()}
          />
        </>
      )}
    </DialogFrame>
  );
}

/** Back to the photos: what was read or typed stays in the draft. */
function BackToDocuments(props: { disabled: boolean; onBack: () => void }): JSX.Element {
  return (
    <button
      type="button"
      disabled={props.disabled}
      className="mb-3 text-[13px] text-neutral-600 underline underline-offset-2 disabled:opacity-40"
      onClick={props.onBack}
    >
      ← Documentos
    </button>
  );
}

/** The side panel, like the client card; Esc closes it unless it is saving. */
function DialogFrame(props: {
  saving: boolean;
  onClose: () => void;
  children: ReactNode;
}): JSX.Element {
  const dialog = useModalDialog();
  return (
    <dialog
      ref={dialog}
      aria-labelledby="new-client-title"
      aria-modal="true"
      onCancel={(event) => {
        event.preventDefault();
        if (!props.saving) props.onClose();
      }}
      className="panel-in fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-dvh w-full max-w-none border-0 bg-white p-0 shadow-[-12px_0_40px_rgba(0,0,0,0.08)] backdrop:bg-neutral-900/15 sm:inset-y-2 sm:right-2 sm:h-[calc(100dvh-1rem)] sm:w-[min(640px,calc(100vw-2rem))] sm:rounded-xl sm:border sm:border-neutral-200/80"
    >
      <div className="flex h-full flex-col">
        <header className="flex items-center gap-3 px-5 pt-5 pb-3">
          <h2 id="new-client-title" className="flex-1 text-[19px] font-semibold">
            Nuevo cliente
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
