'use client';

import type { JSX, SubmitEvent } from 'react';
import { AGENT_TEXT_MAX } from '@insurance-agent-platform/contracts';
import type { ConversationStatusRow } from '@insurance-agent-platform/contracts';
import type { CaseControl } from '@/lib/engine-portal/controls';
import { Button } from '@/components/ui';
import { ControlReceipt, ControlRetry } from './control-receipt';
import { useEngineControl } from './use-engine-control';
import type { ControlOperations } from './use-engine-control';

interface CaseControlsProps {
  readonly status: ConversationStatusRow;
  readonly enabled: boolean;
  readonly operations: ControlOperations;
}
function ConversationControlState({
  status,
}: {
  readonly status: ConversationStatusRow;
}): JSX.Element {
  return (
    <>
      <p>
        {status.agent_talking
          ? 'La conversación está a cargo del agente.'
          : 'La conversación no está tomada por el agente.'}{' '}
        {status.assistant_enabled ? 'Asistente general encendido.' : 'Asistente general apagado.'}
      </p>
      {status.consent_refused ? (
        <p className="text-amber-800">
          El uso automático está detenido por rechazo. Puedes revisar y responder de forma humana;
          devolver el control no está disponible.
        </p>
      ) : status.consent_pending ? (
        <p>
          El aviso sigue pendiente. Devolver el control mantiene la aceptación del aviso antes de
          recopilar datos.
        </p>
      ) : null}
    </>
  );
}
function HumanResponseForm(props: {
  readonly conversationId: string;
  readonly disabled: boolean;
  readonly pending: boolean;
  readonly submit: (action: CaseControl) => void;
}): JSX.Element {
  function submit(event: SubmitEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (props.disabled) return;
    const text = new FormData(event.currentTarget).get('message');
    if (typeof text !== 'string' || text.trim() === '') return;
    props.submit({
      kind: 'send_agent_message',
      action_id: crypto.randomUUID(),
      conversation_id: props.conversationId,
      text: text.trim(),
    });
  }
  return (
    <form onSubmit={submit} className="space-y-2">
      <label className="block space-y-1">
        <span className="text-sm">Respuesta humana</span>
        <textarea
          name="message"
          required
          maxLength={AGENT_TEXT_MAX}
          disabled={props.disabled}
          rows={4}
          className="w-full rounded-xl border p-3"
        />
      </label>
      <p className="text-sm text-neutral-600">
        El envío toma el control de este caso. El servidor comprueba la ventana de WhatsApp; fuera
        de ella se necesita una plantilla aprobada.
      </p>
      <Button type="submit" disabled={props.disabled}>
        {props.pending ? 'Consultando…' : 'Enviar respuesta humana'}
      </Button>
    </form>
  );
}
export function CaseControls(props: CaseControlsProps): JSX.Element {
  const state = useEngineControl(props.operations);
  const disabled = !props.enabled || state.pending || state.locked;
  function control(kind: 'pause_assistant' | 'release_conversation'): void {
    if (disabled || (kind === 'release_conversation' && props.status.consent_refused)) return;
    state.submit({
      kind,
      action_id: crypto.randomUUID(),
      conversation_id: props.status.conversation_id,
    });
  }
  return (
    <section aria-label="Controles de la conversación" className="space-y-4 rounded-2xl border p-5">
      <h2 className="text-lg font-semibold">Atender este caso</h2>
      <ConversationControlState status={props.status} />
      <div className="grid gap-2 sm:grid-cols-2">
        <Button
          variant="secondary"
          disabled={disabled || props.status.agent_talking}
          onClick={() => {
            control('pause_assistant');
          }}
        >
          Tomar control / pausar asistente
        </Button>
        <Button
          variant="secondary"
          disabled={disabled || !props.status.agent_talking || props.status.consent_refused}
          onClick={() => {
            control('release_conversation');
          }}
        >
          Devolver al asistente
        </Button>
      </div>
      <HumanResponseForm
        conversationId={props.status.conversation_id}
        disabled={disabled}
        pending={state.pending}
        submit={state.submit}
      />
      {!props.enabled ? (
        <p>Los controles no están disponibles con esta sesión o conexión al motor.</p>
      ) : null}
      <ControlReceipt progress={state.progress} />
      <ControlRetry progress={state.progress} pending={state.pending} retry={state.retry} />
    </section>
  );
}
