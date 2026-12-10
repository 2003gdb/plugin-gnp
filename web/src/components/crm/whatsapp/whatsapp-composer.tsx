'use client';

// Acts on the client's current conversation: a switch for whether the assistant answers, and a reply box.
import { useRef, type JSX, type SubmitEvent } from 'react';
import { AGENT_TEXT_MAX } from '@insurance-agent-platform/contracts';
import type {
  ActionAccepted,
  ConversationStatusRow,
  PortalAction,
} from '@insurance-agent-platform/contracts';
import { checkEngineControl, sendCaseControl } from '@/app/actions/case-controls';
import { Button, ErrorText, Switch } from '@/components/ui';
import type { ControlProgress } from '@/lib/engine-portal/control-progress';
import { ISSUE_TEXT } from '@/lib/engine-portal/result';
import { useEngineControl, type EngineControlState } from '../use-engine-control';

const REJECTED_WINDOW =
  'No se puede enviar: pasaron más de 24 horas desde el último mensaje del cliente.';

type Said = { text: string; error: boolean } | null;

function receiptText(receipt: ActionAccepted, sending: boolean): Said {
  if (receipt.status === 'pending')
    return { text: sending ? 'Enviando…' : 'Guardando…', error: false };
  if (receipt.status === 'done') return { text: sending ? 'Enviado' : 'Listo', error: false };
  if (receipt.reason === 'service_window_closed') return { text: REJECTED_WINDOW, error: true };
  return { text: sending ? 'No se pudo enviar.' : 'No se pudo cambiar.', error: true };
}

/** Plain words for the last action; null when there is nothing to say. */
export function controlStatusText<Action extends PortalAction>(
  progress: ControlProgress<Action>,
  pending: boolean,
): Said {
  if (progress.action === undefined) return null;
  const sending = progress.action.kind === 'send_agent_message';
  if (pending) return { text: sending ? 'Enviando…' : 'Guardando…', error: false };
  if (progress.receipt !== undefined) return receiptText(progress.receipt, sending);
  return progress.failure === undefined
    ? null
    : { text: ISSUE_TEXT[progress.failure.error], error: true };
}

function Feedback({ state }: { state: EngineControlState }): JSX.Element | null {
  const feedback = controlStatusText(state.progress, state.pending);
  if (feedback === null) return null;
  if (!feedback.error)
    return (
      <p role="status" className="text-[12px] text-neutral-500">
        {feedback.text}
      </p>
    );
  const retryable =
    state.progress.failure !== undefined && state.progress.failure.definitive !== true;
  return (
    <div className="space-y-2">
      <ErrorText>{feedback.text}</ErrorText>
      {retryable ? (
        <Button
          variant="ghost"
          className="w-auto"
          onClick={() => {
            state.retry(false);
          }}
        >
          Reintentar
        </Button>
      ) : null}
    </div>
  );
}

export function WhatsAppComposer({
  status,
  reload,
}: {
  status: ConversationStatusRow;
  reload: () => Promise<void>;
}): JSX.Element {
  const form = useRef<HTMLFormElement>(null);
  const state = useEngineControl({
    submit: sendCaseControl,
    inspect: checkEngineControl,
    reload,
  });
  const busy = state.pending || state.locked;
  const answering = !status.agent_talking;

  function toggle(next: boolean): void {
    if (busy || (next && status.consent_refused)) return;
    state.submit({
      kind: next ? 'release_conversation' : 'pause_assistant',
      action_id: crypto.randomUUID(),
      conversation_id: status.conversation_id,
    });
  }
  function send(event: SubmitEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (busy) return;
    const text = new FormData(event.currentTarget).get('message');
    if (typeof text !== 'string' || text.trim() === '') return;
    state.submit({
      kind: 'send_agent_message',
      action_id: crypto.randomUUID(),
      conversation_id: status.conversation_id,
      text: text.trim(),
    });
    form.current?.reset();
  }

  return (
    <div className="space-y-3 border-t border-neutral-100 pt-3">
      <div className="flex items-center justify-between gap-3">
        <span className="text-[13px] text-neutral-700">
          {answering ? 'El asistente responde' : 'Asistente en pausa · respondes tú'}
        </span>
        <Switch label="El asistente responde" size="sm" checked={answering} onChange={toggle} />
      </div>
      <form ref={form} onSubmit={send} className="flex items-end gap-2">
        <textarea
          name="message"
          aria-label="Mensaje"
          placeholder="Escribe un mensaje"
          required
          rows={2}
          maxLength={AGENT_TEXT_MAX}
          disabled={busy}
          className="min-h-10 flex-1 resize-none rounded-lg border border-neutral-200 px-3 py-2 text-[14px] disabled:opacity-50"
        />
        <Button type="submit" disabled={busy} className="w-auto shrink-0">
          Enviar
        </Button>
      </form>
      <Feedback state={state} />
    </div>
  );
}
