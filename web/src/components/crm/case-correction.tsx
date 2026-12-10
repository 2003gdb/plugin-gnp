'use client';

import { useState, useTransition } from 'react';
import type { JSX, SubmitEvent } from 'react';
import type { ActionAccepted, CaptureCatalogField } from '@insurance-agent-platform/contracts';
import { Button, ErrorText } from '@/components/ui';
import { ISSUE_TEXT } from '@/lib/engine-portal/result';
import type { PortalResult } from '@/lib/engine-portal/result';
import { REJECTION_TEXT } from './case-labels';
import { CaseValueInput } from './case-value-input';
import { currentList, formCatalogValue } from '@/lib/engine-portal/catalog-values';

export interface CorrectionTarget {
  readonly conversationId: string;
  readonly subjectId: string;
  readonly field: string;
  readonly version: number;
}
export interface CorrectionOperations {
  readonly submit: (input: unknown) => Promise<PortalResult<ActionAccepted>>;
  readonly inspect: (
    conversationId: string,
    actionId: string,
  ) => Promise<PortalResult<ActionAccepted>>;
  readonly reload: () => Promise<void>;
}
type Intent = CorrectionTarget & {
  readonly actionId: string;
  readonly value?: string;
  readonly delete?: true;
};

function actionBody(intent: Intent): unknown {
  return {
    kind: 'capture_field',
    action_id: intent.actionId,
    conversation_id: intent.conversationId,
    subject_id: intent.subjectId,
    field: intent.field,
    expected_version: intent.version,
    ...(intent.delete === true ? { delete: true } : { value: intent.value }),
  };
}

interface CorrectionProps {
  readonly target: CorrectionTarget;
  readonly operations: CorrectionOperations;
  readonly disabled: boolean;
  readonly metadata: CaptureCatalogField | undefined;
  readonly current: unknown;
}

function formIntent(props: CorrectionProps, form: FormData): Intent | undefined {
  const target = props.target;
  if (form.get('delete') === 'on')
    return { ...target, actionId: crypto.randomUUID(), delete: true };
  const value = formCatalogValue(props.metadata, form);
  return value.ok ? { ...target, actionId: crypto.randomUUID(), value: value.value } : undefined;
}

function useCorrection(props: CorrectionProps) {
  const [intent, setIntent] = useState<Intent>();
  const [receipt, setReceipt] = useState<ActionAccepted>();
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const locked =
    intent !== undefined && receipt?.status !== 'rejected' && receipt?.status !== 'done';
  function run(work: () => Promise<PortalResult<ActionAccepted>>): void {
    startTransition(async () => {
      setError(undefined);
      try {
        const result = await work();
        if (!result.ok) {
          setError(ISSUE_TEXT[result.error]);
          return;
        }
        setReceipt(result.value);
        if (result.value.status !== 'pending') await props.operations.reload();
      } catch {
        setError(
          'No se confirmó el resultado. Consulta el estado antes de enviar otra corrección.',
        );
      }
    });
  }
  function submit(event: SubmitEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (props.disabled || pending || locked) return;
    const next = formIntent(props, new FormData(event.currentTarget));
    if (next === undefined) {
      setError(
        'Selecciona valores válidos, sin combinar una negativa con otros códigos de su grupo. Una lista vacía no significa ausencia.',
      );
      return;
    }
    setIntent(next);
    setReceipt(undefined);
    run(() => props.operations.submit(actionBody(next)));
  }
  return { intent, receipt, error, pending, locked, run, submit };
}

function CorrectionReceipt({
  receipt,
}: {
  readonly receipt: ActionAccepted | undefined;
}): JSX.Element | null {
  if (receipt === undefined) return null;
  if (receipt.status === 'pending') return <p role="status">En cola. Todavía no se ha aplicado.</p>;
  if (receipt.status === 'done') return <p role="status">Aplicada por el motor.</p>;
  return <p role="alert">{REJECTION_TEXT[receipt.reason]}</p>;
}

function CorrectionForm(props: {
  readonly version: number;
  readonly disabled: boolean;
  readonly pending: boolean;
  readonly submit: (event: SubmitEvent<HTMLFormElement>) => void;
  readonly metadata: CaptureCatalogField | undefined;
  readonly current: unknown;
}): JSX.Element {
  return (
    <form onSubmit={props.submit} className="space-y-2">
      <CaseValueInput metadata={props.metadata} current={props.current} disabled={props.disabled} />
      {props.version === 0 ? null : (
        <label className="flex gap-2 text-sm">
          <input type="checkbox" name="delete" disabled={props.disabled} />
          Retirar este dato conservando su historial
        </label>
      )}
      <Button type="submit" disabled={props.disabled}>
        {props.pending ? 'Consultando…' : 'Enviar corrección'}
      </Button>
    </form>
  );
}

function CorrectionControls(props: {
  readonly state: ReturnType<typeof useCorrection>;
  readonly disabled: boolean;
  readonly operations: CorrectionOperations;
}): JSX.Element | null {
  const { state, operations } = props;
  const intent = state.intent;
  if (intent === undefined) return null;
  return (
    <div className="flex flex-wrap gap-2">
      <Button
        variant="secondary"
        disabled={state.pending}
        onClick={() => {
          state.run(() => operations.inspect(intent.conversationId, intent.actionId));
        }}
      >
        Consultar estado
      </Button>
      {state.error === undefined || props.disabled ? null : (
        <Button
          variant="secondary"
          disabled={state.pending}
          onClick={() => {
            state.run(() => operations.submit(actionBody(intent)));
          }}
        >
          Reintentar la misma solicitud
        </Button>
      )}
    </div>
  );
}

export function CaseCorrection(props: CorrectionProps): JSX.Element {
  const listInvalid =
    props.metadata?.type.kind === 'multi_enum' && !currentList(props.metadata, props.current).ok;
  const disabled = props.disabled || listInvalid;
  const state = useCorrection({ ...props, disabled });
  return (
    <div className="space-y-2">
      <CorrectionForm
        version={props.target.version}
        disabled={disabled || state.pending || state.locked}
        pending={state.pending}
        submit={state.submit}
        metadata={props.metadata}
        current={props.current}
      />
      <ErrorText>{state.error}</ErrorText>
      <CorrectionReceipt receipt={state.receipt} />
      <CorrectionControls state={state} disabled={disabled} operations={props.operations} />
    </div>
  );
}
