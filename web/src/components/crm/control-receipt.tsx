'use client';

import type {
  ActionAccepted,
  PortalAction,
  PortalActionKind,
} from '@insurance-agent-platform/contracts';
import type { EngineControl } from '@/lib/engine-portal/controls';
import type { JSX } from 'react';
import { Button, ErrorText } from '@/components/ui';
import type { PortalFailure } from '@/lib/engine-portal/result';
import { ISSUE_TEXT } from '@/lib/engine-portal/result';
import { controlActionLabel } from '@/lib/engine-portal/control-progress';
import type { ControlProgress } from '@/lib/engine-portal/control-progress';
import { REJECTION_TEXT } from './case-labels';

function doneText(kind: PortalActionKind): string {
  if (kind === 'send_agent_message')
    return 'Procesada por el motor. La entrega de WhatsApp se comprueba por separado.';
  return kind === 'set_assistant_enabled'
    ? 'Configuración registrada. Actualiza para comprobar el estado.'
    : 'Procesada por el motor. Actualiza para comprobar el estado del caso.';
}
function ReceiptState({
  receipt,
  kind,
}: {
  readonly receipt: ActionAccepted | undefined;
  readonly kind: PortalActionKind;
}): JSX.Element | null {
  if (receipt === undefined) return null;
  if (receipt.status === 'pending') return <p role="status">En cola; todavía no se ha aplicado.</p>;
  return receipt.status === 'rejected' ? (
    <p role="alert">Rechazada: {REJECTION_TEXT[receipt.reason]}</p>
  ) : (
    <p role="status">{doneText(kind)}</p>
  );
}
function failureText(failure: PortalFailure): string {
  return failure.error === 'not_found' && failure.definitive !== true
    ? 'Aún no hay recibo para esta solicitud. Consulta de nuevo o reintenta la misma solicitud.'
    : ISSUE_TEXT[failure.error];
}
export function ControlReceipt<Action extends PortalAction = EngineControl>({
  progress,
  label,
}: {
  readonly progress: ControlProgress<Action>;
  readonly label?: string;
}): JSX.Element | null {
  if (progress.action === undefined) return null;
  const receipt = progress.receipt;
  return (
    <div className="space-y-2 text-sm">
      <p>
        {label ?? controlActionLabel(progress.action.kind)} · Solicitud {progress.action.action_id}
      </p>
      <ReceiptState receipt={receipt} kind={progress.action.kind} />
      <ErrorText>
        {progress.failure === undefined ? undefined : failureText(progress.failure)}
      </ErrorText>
      {progress.uncertain === true ? (
        <p>
          El resultado sigue sin confirmar. Conservamos el identificador para evitar duplicados.
        </p>
      ) : null}
    </div>
  );
}
export function ControlRetry<Action extends PortalAction = EngineControl>(props: {
  readonly progress: ControlProgress<Action>;
  readonly pending: boolean;
  readonly retry: (inspect: boolean) => void;
}): JSX.Element | null {
  if (props.progress.action === undefined) return null;
  return (
    <div className="flex flex-wrap gap-2">
      <Button
        variant="secondary"
        disabled={props.pending}
        onClick={() => {
          props.retry(true);
        }}
      >
        Consultar solicitud
      </Button>
      <Button
        variant="secondary"
        disabled={
          props.pending ||
          props.progress.receipt?.status === 'done' ||
          props.progress.receipt?.status === 'rejected' ||
          (props.progress.failure?.definitive === true && props.progress.uncertain !== true)
        }
        onClick={() => {
          props.retry(false);
        }}
      >
        Reintentar misma solicitud
      </Button>
    </div>
  );
}
