'use client';

import { useCallback, useEffect, useRef, useState, type JSX } from 'react';
import { listPaths } from '@/lib/crm/list-query';
import type { ExistingClient } from '@/lib/crm/new-client';
import type { Portfolio } from '@/lib/crm/portfolio-types';
import { createClientCache } from '../client-cache';
import { lookupQuery, policyOnlyDraft } from './draft';
import { IntakeContent, IntakeSuccess } from './intake-content';
import {
  deleteIntakeDraft,
  hasPolicyWizardProgress,
  loadPolicyWizardDraft,
  policyWizardDraftKey,
  saveIntakeDraft,
  type StoredPolicyWizardDraft,
} from './intake-draft-store';
import { fullName } from './intake-summary';
import { DialogFrame, IntakeFooter } from './intake-frame';
import { useIntakeMatches } from './intake-matches';
import { IntakeProgress } from './intake-progress';
import {
  hasStepData,
  incompleteIneBlocksStep,
  intakeStepTitle,
  intakeSteps,
  stepProblem,
  type IntakeStep,
} from './intake-flow';
import { useClientDraft } from './use-client-draft';
import { useDocumentReader } from './use-document-reader';
import { useSave } from './use-save-intake';

const DRAFT_SAVE_DEBOUNCE_MS = 150;

interface Props {
  scope: string;
  viewAs: string | undefined;
  onClose: () => void;
  onCloseSaved: () => void;
  onView: (id: string) => void;
}

export function IntakeWizard(props: Props): JSX.Element {
  const draftKey = policyWizardDraftKey(props.scope);
  const [hydrated, setHydrated] = useState(false);
  const [step, setStep] = useState<IntakeStep>('file');
  const [editors, setEditors] = useState<Partial<Record<IntakeStep, boolean>>>({});
  const [newPolicyHolder, setNewPolicyHolder] = useState(false);
  const [recipient, setRecipient] = useState<ExistingClient>();
  const [portfolio, setPortfolio] = useState<Portfolio>();
  const latestSelection = useRef(0);
  const [loadingClient, setLoadingClient] = useState(false);
  const [ignoreMatch, setIgnoreMatch] = useState(false);
  const [returnToReview, setReturnToReview] = useState(false);
  const [error, setError] = useState<string>();
  const [saved, setSaved] = useState<{ id: string; title: string; name: string }>();

  const savedRef = useRef(false);
  const pendingDraftRef = useRef<StoredPolicyWizardDraft | null>(null);
  const pendingDeleteRef = useRef(false);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const draft = useClientDraft();
  const { restore: restoreDraftState, setExisting: setExistingClient } = draft;
  const reader = useDocumentReader(draft.readDocument);
  const { restore: restoreFiles, snapshot: snapshotFiles } = reader;

  const loadPortfolioFor = useCallback(
    async (client: ExistingClient, options: { goToReview: boolean }): Promise<void> => {
      const request = ++latestSelection.current;
      setLoadingClient(true);
      setError(undefined);
      try {
        const api = listPaths(props.viewAs).api;
        const detail = await createClientCache(api, fetch, api).load(client.id);
        if (request !== latestSelection.current) return;
        if (detail.portfolio === null) throw new Error();
        setExistingClient(client.id, detail.portfolio);
        setPortfolio(detail.portfolio);
        setRecipient(client);
        if (options.goToReview) {
          setNewPolicyHolder(false);
          setIgnoreMatch(false);
          setStep('review');
        }
      } catch {
        if (request !== latestSelection.current) return;
        if (!options.goToReview) {
          setExistingClient(undefined);
          setPortfolio(undefined);
          setRecipient(undefined);
          setStep('match');
        }
        setError('No se pudo abrir la ficha. Vuelve a seleccionar al cliente.');
      } finally {
        if (request === latestSelection.current) setLoadingClient(false);
      }
    },
    [setExistingClient, props.viewAs],
  );

  // Restore any saved local draft once when the wizard opens.
  useEffect(() => {
    let alive = true;
    void loadPolicyWizardDraft(draftKey)
      .then((stored) => {
        if (!alive) return;
        if (stored !== null) {
          restoreDraftState({
            manual: stored.manual,
            documents: stored.documents,
            vehicleSelections: stored.vehicleSelections,
          });
          restoreFiles(stored.files);
          setNewPolicyHolder(stored.newPolicyHolder);
          setEditors(stored.editors);
          setStep(stored.step);
          if (stored.recipient !== undefined) {
            setRecipient(stored.recipient);
            void loadPortfolioFor(stored.recipient, { goToReview: false });
          }
        }
      })
      .finally(() => {
        if (alive) setHydrated(true);
      });
    return () => {
      alive = false;
    };
  }, [draftKey, restoreDraftState, restoreFiles, loadPortfolioFor]);

  const hasProgress = hasPolicyWizardProgress({
    step,
    newPolicyHolder,
    recipient,
    manual: draft.state.manual,
    documents: draft.state.documents,
    files: reader.files,
  });

  // Auto-save progress to IndexedDB with a short debounce, flushing on unmount if dirty.
  useEffect(() => {
    if (!hydrated || savedRef.current || saved !== undefined) return;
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
    const snapshot: StoredPolicyWizardDraft = {
      version: 1,
      key: draftKey,
      kind: 'policy-wizard',
      updatedAt: Date.now(),
      step,
      newPolicyHolder,
      editors,
      ...(recipient === undefined ? {} : { recipient }),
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
    hydrated,
    saved,
    hasProgress,
    draftKey,
    step,
    newPolicyHolder,
    editors,
    recipient,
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
      if (savedRef.current) return;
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

  const quickPolicy = !newPolicyHolder && recipient !== undefined;
  const reviewDraft = quickPolicy ? { ...draft, state: policyOnlyDraft(draft.state) } : draft;
  const files = quickPolicy ? reader.files.filter((file) => file.slot === 'poliza') : reader.files;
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
        void deleteIntakeDraft(draftKey);
        const attached = reviewDraft.state.draft.policies[0]?.existingPolicyId !== undefined;
        setSaved({
          id,
          title: attached ? 'Póliza actualizada' : 'Póliza guardada',
          name: recipient?.name ?? fullName(draft.state),
        });
      },
    },
    reviewDraft,
    files,
  );

  const steps = intakeSteps(newPolicyHolder);
  const index = Math.max(0, steps.indexOf(step));
  const query = lookupQuery(draft.state.draft);
  const autoMatch =
    hydrated &&
    (step === 'match' ||
      (step === 'review' && recipient === undefined && !saver.saving && saved === undefined));
  const unrecognized =
    query.fullName === '' &&
    query.rfc === '' &&
    query.curp === '' &&
    query.phone.number === '' &&
    !query.policyNumbers.some(Boolean);
  const insurer = draft.state.draft.policies[0]?.fields['insurer'];
  const matches = useIntakeMatches(
    autoMatch && !unrecognized
      ? {
          ...query,
          ...(insurer !== undefined ? { policyInsurer: insurer } : {}),
        }
      : null,
    props.viewAs,
  );

  function go(next: IntakeStep): void {
    setError(undefined);
    setIgnoreMatch(false);
    setStep(next);
  }

  function clearRecipient(): void {
    ++latestSelection.current;
    setLoadingClient(false);
    draft.setExisting(undefined);
    setPortfolio(undefined);
    setRecipient(undefined);
  }

  function discardDraft(): void {
    if (saveTimerRef.current !== null) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    pendingDraftRef.current = null;
    pendingDeleteRef.current = false;
    ++latestSelection.current;
    setLoadingClient(false);
    setPortfolio(undefined);
    setRecipient(undefined);
    setNewPolicyHolder(false);
    setEditors({});
    setIgnoreMatch(false);
    setReturnToReview(false);
    setError(undefined);
    setStep('file');
    draft.reset();
    reader.reset();
    void deleteIntakeDraft(draftKey);
  }

  function back(): void {
    const previous = returnToReview ? 'review' : steps[index - 1];
    setReturnToReview(false);
    if (previous === undefined) return;
    if (previous === 'file' || previous === 'match') clearRecipient();
    go(previous);
  }

  function setEditor(section: IntakeStep, open: boolean): void {
    setError(undefined);
    setEditors((previous) => ({ ...previous, [section]: open }));
  }

  const editorOpen = editors[step] === true;
  const awaitingIneSide = incompleteIneBlocksStep(step, files);
  const validation = stepProblem(step, reviewDraft.state.draft);
  const needsEditor =
    !editorOpen && validation !== undefined && (step === 'identity' || step === 'review');

  function next(): void {
    if (awaitingIneSide) return;
    if (needsEditor) {
      setEditor(step, true);
      return;
    }
    if (validation !== undefined) {
      setError(validation);
      return;
    }
    if (step === 'review') {
      setError(undefined);
      void saver.save();
      return;
    }
    const nextStep = returnToReview ? 'review' : steps[index + 1];
    setReturnToReview(false);
    if (nextStep !== undefined) go(nextStep);
  }

  const locked = !hydrated || reader.busy || saver.saving || loadingClient;
  const blockForMatch =
    step === 'review' &&
    recipient === undefined &&
    (matches.pending || (matches.clients.length > 0 && !ignoreMatch));
  const showError = error ?? (step === 'review' ? saver.error : undefined);
  const identityStarted =
    reader.files.some((file) => file.slot === 'ine') ||
    fullName(draft.state) !== '' ||
    draft.state.draft.phone.number.trim() !== '';
  const policyStarted = hasStepData('file', draft.state.draft, reader.files);
  const optional =
    (step === 'address' || step === 'vehicle') && !hasStepData(step, draft.state.draft, reader.files);
  const awaitInput =
    !editorOpen &&
    ((step === 'file' && !policyStarted) || (step === 'identity' && !identityStarted));
  const nextLabel =
    step === 'match' || awaitInput
      ? undefined
      : needsEditor && !awaitingIneSide
        ? 'Completar datos'
        : step === 'review'
          ? 'Guardar'
          : optional
            ? 'Omitir por ahora'
            : 'Continuar';
  return (
    <DialogFrame
      centered
      title={saved?.title ?? intakeStepTitle(step, files, editorOpen)}
      focusOnChange={saved === undefined ? step : 'saved'}
      saving={saver.saving}
      onClose={saved === undefined ? props.onClose : props.onCloseSaved}
      progress={
        <IntakeProgress
          current={index}
          total={steps.length}
          complete={saved !== undefined}
          onDiscard={hasProgress && saved === undefined ? discardDraft : undefined}
          discardDisabled={locked}
        />
      }
      footer={
        awaitInput && index === 0 ? undefined : (
          <IntakeFooter
            step={step}
            error={showError}
            waiting={
              loadingClient
                ? 'Abriendo ficha…'
                : step === 'review' && matches.pending
                  ? 'Buscando coincidencias…'
                  : step === 'review' && awaitingIneSide
                    ? 'Completa la INE para guardar.'
                    : undefined
            }
            locked={locked}
            saving={saver.saving}
            showBack={index > 0}
            blockAdvance={blockForMatch || awaitingIneSide}
            nextLabel={nextLabel}
            savedId={saved?.id}
            onBack={back}
            onNext={next}
            onCloseSaved={props.onCloseSaved}
            onView={props.onView}
          />
        )
      }
    >
      {saved !== undefined ? (
        <IntakeSuccess name={saved.name} />
      ) : (
        <div key={step} className="@container pb-5 pt-2">
          <fieldset className="min-w-0" disabled={!hydrated || loadingClient || saver.saving}>
            <IntakeContent
              step={step}
              reader={reader}
              draft={reviewDraft}
              portfolio={portfolio}
              recipient={recipient}
              quickPolicy={quickPolicy}
              matches={matches}
              ignoreMatch={ignoreMatch}
              unrecognized={unrecognized}
              viewAs={props.viewAs}
              files={files}
              editorOpen={editorOpen}
              onToggleEditor={() => {
                setEditor(step, !editorOpen);
              }}
              onSelect={(client) => {
                void loadPortfolioFor(client, { goToReview: true });
              }}
              onNew={() => {
                clearRecipient();
                setNewPolicyHolder(true);
                go('identity');
              }}
              onEditStep={(section) => {
                setReturnToReview(true);
                setEditor(section, true);
                go(section);
              }}
              onIgnoreMatch={() => {
                setIgnoreMatch(true);
              }}
            />
          </fieldset>
        </div>
      )}
    </DialogFrame>
  );
}
