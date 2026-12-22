'use client';

// Existing-client uploads ("+ Póliza" and "Subir documentos"): documents first (or by hand),
// then review, then one save. Progress (including selected files and OCR results) is persisted
// locally in IndexedDB until saved or explicitly discarded; originals upload only on confirm.
import { useEffect, useRef, useState, type JSX } from 'react';
import type { ExistingClient } from '@/lib/crm/new-client';
import { useSave } from './use-save-intake';
import { listPaths } from '@/lib/crm/list-query';
import type { Portfolio } from '@/lib/crm/portfolio-types';
import { createClientCache } from '../client-cache';
import { Button } from '../controls/button';
import { ChevronIcon } from '../icons';
import {
  clientDialogDraftKey,
  deleteIntakeDraft,
  hasClientDialogProgress,
  loadClientDialogDraft,
  saveIntakeDraft,
  type StoredClientDialogDraft,
} from './intake-draft-store';
import { DialogFrame } from './intake-frame';
import { DiscardDraftButton } from './intake-progress';
import { lookupQuery } from './draft';
import { DocumentStep } from './document-step';
import { ReviewStep } from './review-step';
import { useClientDraft } from './use-client-draft';
import { useDocumentReader } from './use-document-reader';
import { useExistingClients } from './use-existing-clients';

const DRAFT_SAVE_DEBOUNCE_MS = 150;

interface Props {
  viewAs: string | undefined;
  portfolio?: Portfolio | undefined;
  policyOnly?: boolean | undefined;
  onClose: () => void;
  onCreated: (id: string) => void;
}

export function NewClientDialog(props: Props): JSX.Element {
  const draftKey =
    props.portfolio === undefined
      ? undefined
      : clientDialogDraftKey(
          props.viewAs ?? 'self',
          props.portfolio.person.id,
          props.policyOnly === true,
        );
  const [hydrated, setHydrated] = useState(draftKey === undefined);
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
  const savedRef = useRef(false);
  const pendingDraftRef = useRef<StoredClientDialogDraft | null>(null);
  const pendingDeleteRef = useRef(false);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const draft = useClientDraft(props.portfolio);
  const { restore: restoreDraftState } = draft;
  const reader = useDocumentReader(draft.readDocument);
  const { restore: restoreFiles, snapshot: snapshotFiles } = reader;
  const initialPortfolioRef = useRef(props.portfolio);

  useEffect(() => {
    if (draftKey === undefined) return;
    let alive = true;
    void loadClientDialogDraft(draftKey)
      .then((stored) => {
        if (!alive || stored === null) return;
        const initialPortfolio = initialPortfolioRef.current;
        const contactMeta =
          initialPortfolio === undefined
            ? {}
            : {
                existingContactId: initialPortfolio.person.id,
                contactUpdatedAt: initialPortfolio.person.updated_at,
              };
        restoreDraftState(
          {
            manual: { ...stored.manual, ...contactMeta },
            documents: stored.documents,
            vehicleSelections: stored.vehicleSelections,
          },
          initialPortfolio,
        );
        restoreFiles(stored.files);
        setStep(stored.step);
      })
      .finally(() => {
        if (alive) setHydrated(true);
      });
    return () => {
      alive = false;
    };
  }, [draftKey, restoreDraftState, restoreFiles]);

  const hasProgress = hasClientDialogProgress({
    step,
    manual: draft.state.manual,
    documents: draft.state.documents,
    files: reader.files,
  });

  useEffect(() => {
    if (draftKey === undefined || !hydrated || savedRef.current) return;
    if (saveTimerRef.current !== null) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    if (!hasProgress) {
      pendingDraftRef.current = null;
      pendingDeleteRef.current = true;
      saveTimerRef.current = setTimeout(() => {
        saveTimerRef.current = null;
        pendingDeleteRef.current = false;
        void deleteIntakeDraft(draftKey);
      }, DRAFT_SAVE_DEBOUNCE_MS);
      return;
    }
    const snapshot: StoredClientDialogDraft = {
      version: 1,
      key: draftKey,
      kind: 'client-dialog',
      updatedAt: Date.now(),
      step,
      manual: draft.state.manual,
      documents: draft.state.documents,
      vehicleSelections: draft.state.vehicleSelections,
      files: snapshotFiles(),
    };
    pendingDraftRef.current = snapshot;
    pendingDeleteRef.current = false;
    saveTimerRef.current = setTimeout(() => {
      saveTimerRef.current = null;
      const toWrite = pendingDraftRef.current;
      pendingDraftRef.current = null;
      if (toWrite !== null) void saveIntakeDraft(toWrite);
    }, DRAFT_SAVE_DEBOUNCE_MS);
  }, [
    draftKey,
    hydrated,
    hasProgress,
    step,
    draft.state.manual,
    draft.state.documents,
    draft.state.vehicleSelections,
    reader.files,
    snapshotFiles,
  ]);

  useEffect(
    () => () => {
      if (saveTimerRef.current !== null) {
        clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      if (draftKey === undefined || savedRef.current) return;
      if (pendingDraftRef.current !== null) {
        void saveIntakeDraft(pendingDraftRef.current);
        pendingDraftRef.current = null;
      } else if (pendingDeleteRef.current) {
        void deleteIntakeDraft(draftKey);
        pendingDeleteRef.current = false;
      }
    },
    [draftKey],
  );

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

  function discardDraft(): void {
    if (saveTimerRef.current !== null) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    pendingDraftRef.current = null;
    pendingDeleteRef.current = false;
    setMatchError(undefined);
    setStep('documentos');
    draft.reset(props.portfolio);
    reader.reset();
    if (draftKey !== undefined) void deleteIntakeDraft(draftKey);
  }

  const saver = useSave(
    {
      viewAs: props.viewAs,
      onCreated: (id) => {
        savedRef.current = true;
        pendingDraftRef.current = null;
        pendingDeleteRef.current = false;
        if (saveTimerRef.current !== null) {
          clearTimeout(saveTimerRef.current);
          saveTimerRef.current = null;
        }
        if (draftKey !== undefined) void deleteIntakeDraft(draftKey);
        props.onCreated(id);
      },
    },
    draft,
    reader.files,
  );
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
      {draftKey !== undefined && hasProgress ? (
        <div className="flex justify-end pb-2">
          <DiscardDraftButton
            disabled={!hydrated || reader.busy || saver.saving || loadingMatch}
            onDiscard={discardDraft}
          />
        </div>
      ) : null}
      {step === 'documentos' ? (
        <DocumentStep
          policyOnly={props.policyOnly}
          files={reader.files}
          onRemove={reader.remove}
          slots={reader.slots}
          busy={!hydrated || reader.busy}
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
          <fieldset disabled={!hydrated || loadingMatch || saver.saving} className="min-w-0">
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
