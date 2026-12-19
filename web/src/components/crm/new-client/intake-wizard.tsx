'use client';

import { useRef, useState, type JSX } from 'react';
import { listPaths } from '@/lib/crm/list-query';
import type { ExistingClient } from '@/lib/crm/new-client';
import type { Portfolio } from '@/lib/crm/portfolio-types';
import { createClientCache } from '../client-cache';
import { lookupQuery, policyOnlyDraft } from './draft';
import { IntakeContent, IntakeSuccess } from './intake-content';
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
  type IntakeMode,
  type IntakeStep,
} from './intake-flow';
import { useClientDraft } from './use-client-draft';
import { useDocumentReader } from './use-document-reader';
import { useSave } from './use-save-intake';

interface Props {
  mode: IntakeMode;
  viewAs: string | undefined;
  onClose: () => void;
  onCloseSaved: () => void;
  onView: (id: string) => void;
}

export function IntakeWizard(props: Props): JSX.Element {
  const { mode } = props;
  const [step, setStep] = useState<IntakeStep>(mode === 'client' ? 'identity' : 'file');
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

  const draft = useClientDraft();
  const reader = useDocumentReader(draft.readDocument);
  const quickPolicy = mode === 'policy' && !newPolicyHolder && recipient !== undefined;
  const reviewDraft = quickPolicy ? { ...draft, state: policyOnlyDraft(draft.state) } : draft;
  const files = quickPolicy ? reader.files.filter((file) => file.slot === 'poliza') : reader.files;
  const saver = useSave(
    {
      viewAs: props.viewAs,
      onCreated: (id) => {
        const attached = reviewDraft.state.draft.policies[0]?.existingPolicyId !== undefined;
        setSaved({
          id,
          title:
            mode === 'policy'
              ? attached
                ? 'Póliza actualizada'
                : 'Póliza guardada'
              : 'Cliente guardado',
          name: recipient?.name ?? fullName(draft.state),
        });
      },
    },
    reviewDraft,
    files,
  );

  const steps = intakeSteps(mode, newPolicyHolder);
  const index = steps.indexOf(step);
  const query = lookupQuery(draft.state.draft);
  const autoMatch =
    step === 'match' ||
    (step === 'review' && recipient === undefined && !saver.saving && saved === undefined);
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
          ...(mode === 'policy' && insurer !== undefined ? { policyInsurer: insurer } : {}),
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

  async function selectClient(client: ExistingClient): Promise<void> {
    const request = ++latestSelection.current;
    setLoadingClient(true);
    setError(undefined);
    try {
      const api = listPaths(props.viewAs).api;
      const detail = await createClientCache(api, fetch, api).load(client.id);
      if (request !== latestSelection.current) return;
      if (detail.portfolio === null) throw new Error();
      draft.setExisting(client.id, detail.portfolio);
      setPortfolio(detail.portfolio);
      setRecipient(client);
      if (step === 'match') setNewPolicyHolder(false);
      go('review');
    } catch {
      if (request !== latestSelection.current) return;
      setError('No se pudo abrir la ficha. Vuelve a seleccionar al cliente.');
    } finally {
      if (request === latestSelection.current) setLoadingClient(false);
    }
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
  const validation = stepProblem(step, reviewDraft.state.draft, {
    hasPolicyFile: files.some((file) => file.slot === 'poliza'),
    mode,
  });
  const needsEditor =
    !editorOpen &&
    validation !== undefined &&
    (step === 'identity' || (mode === 'policy' && step === 'review'));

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

  const locked = reader.busy || saver.saving || loadingClient;
  const blockForMatch =
    step === 'review' &&
    recipient === undefined &&
    (matches.pending || (matches.clients.length > 0 && !ignoreMatch));
  const showError = error ?? (step === 'review' ? saver.error : undefined);
  const identityStarted =
    reader.files.some((file) => file.slot === 'ine') ||
    fullName(draft.state) !== '' ||
    draft.state.draft.phone.number.trim() !== '';
  const policyStarted = hasStepData('policy', draft.state.draft, reader.files);
  const optional =
    (step === 'address' || step === 'vehicle' || step === 'policy') &&
    !hasStepData(step, draft.state.draft, reader.files);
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
        <IntakeProgress current={index} total={steps.length} complete={saved !== undefined} />
      }
      footer={
        awaitInput && index === 0 ? undefined : (
          <IntakeFooter
            step={step}
            mode={mode}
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
          <fieldset className="min-w-0" disabled={loadingClient || saver.saving}>
            <IntakeContent
              step={step}
              mode={mode}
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
                void selectClient(client);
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
