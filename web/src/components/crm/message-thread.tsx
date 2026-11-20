// Conversation bubbles: customer on the left, assistant and agent on the right.
import type { JSX } from 'react';
import type { Message } from '@/types';
import { formatMessageTime } from './format';

const SENDER_LABEL: Record<Message['sender'], string | null> = {
  customer: null,
  bot: 'Asistente',
  agent: 'Tú',
};

type ThreadMessage = Pick<Message, 'id' | 'sender' | 'body' | 'created_at' | 'status' | 'error'>;

export function MessageThread({ messages }: { messages: ThreadMessage[] }): JSX.Element {
  if (messages.length === 0) {
    return <p className="py-8 text-center text-sm text-neutral-500">Todavía no hay mensajes.</p>;
  }
  // column-reverse keeps the newest message in view without any script.
  return (
    <ol className="flex max-h-[60dvh] flex-col-reverse gap-3 overflow-y-auto py-2">
      {[...messages].reverse().map((m) => {
        const mine = m.sender !== 'customer';
        const failed = m.status === 'failed';
        const label = SENDER_LABEL[m.sender];
        const bubble = failed
          ? 'border-2 border-red-600 bg-white text-neutral-900'
          : mine
            ? 'bg-neutral-900 text-white'
            : 'bg-neutral-100 text-neutral-900';
        return (
          <li key={m.id} className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
            <div
              className={`max-w-[85%] whitespace-pre-wrap break-words rounded-2xl px-4 py-2 text-base ${bubble}`}
            >
              {m.body}
            </div>
            <span className="mt-1 text-xs text-neutral-500">
              {label !== null ? `${label} · ` : ''}
              {formatMessageTime(m.created_at)}
            </span>
            {failed ? (
              <span
                role="alert"
                className="mt-1 max-w-[85%] text-right text-xs font-medium text-red-700"
              >
                No enviado · {m.error ?? 'No se pudo enviar.'}
              </span>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}
