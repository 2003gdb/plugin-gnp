'use client';

// "+ Nuevo cliente" and existing-client uploads: documents first (or by hand), then the review,
// then one save. Closing the dialog drops the draft and OCR worker without uploading anything;
// confirming uploads the originals privately and saves everything together.
import { useRef, useState, type JSX } from 'react';
import type { ExistingClient } from '@/lib/crm/new-client';
import { useSave } from './use-save-intake';
import { listPaths } from '@/lib/crm/list-query';
import type { Portfolio } from '@/lib/crm/portfolio-types';
import { createClientCache } from '../client-cache';
import { Button } from '../controls/button';
import { ChevronIcon } from '../icons';
import { DialogFrame } from './intake-frame';
import { lookupQuery } from './draft';
import { DocumentStep } from './document-step';
import { ReviewStep } from './review-step';
import { useClientDraft } from './use-client-draft';
import { useDocumentReader } from './use-document-reader';
import { useExistingClients } from './use-existing-clients';

interface Props {
  viewAs: string | undefined;
  portfolio?: Portfolio | undefined;
  policyOnly?: boolean | undefined;
  onClose: () => void;
  onCreated: (id: string) => void;
}

export function NewClientDialog(props: Props): JSX.Element {
  const [step, setStep] = useState<'documentos' | 'revision'>('documentos');
  const [portfolio, setPortfolio] = useState(props.portfolio);
  const [existing, setExisting] = useState<ExistingClient | undefined>(() =>
    props.portfolio === undefined
      ? undefined
      : {
          id: props.portfolio.person.id,
          name: props.portfolio.person.name,
          reason: '',
        },
  );
  const latestSelection = useRef(0);
  const [loadingMatch, setLoadingMatch] = useState(false);
  const [matchError, setMatchError] = useState<string>();
  const draft = useClientDraft(props.portfolio);
  const reader = useDocumentReader(draft.readDocument);
  async function selectExisting(client: ExistingClient | undefined): Promise<void> {
    const request = ++latestSelection.current;
    setMatchError(undefined);
    if (client === undefined) {
      draft.setExisting(undefined);
      setPortfolio(undefined);
      setExisting(undefined);
      setLoadingMatch(false);
      return;
    }
    setLoadingMatch(true);
    try {
      const api = listPaths(props.viewAs).api;
      const detail = await createClientCache(api, fetch, api).load(client.id);
      if (request !== latestSelection.current) return;
      if (detail.portfolio === null) throw new Error();
      draft.setExisting(client.id, detail.portfolio);
      setPortfolio(detail.portfolio);
      setExisting(client);
    } catch {
      if (request !== latestSelection.current) return;
      setMatchError('No se pudo abrir la ficha. Vuelve a seleccionar al cliente.');
    } finally {
      if (request === latestSelection.current) setLoadingMatch(false);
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
      title={
        props.portfolio === undefined
          ? 'Nuevo cliente'
          : props.policyOnly === true
            ? 'Subir póliza'
            : 'Subir documentos'
      }
      saving={saver.saving}
      onClose={props.onClose}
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
            disabled={saver.saving || loadingMatch}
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
              allowRemote={props.viewAs === undefined}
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
