// Conversation bubbles: customer on the left, assistant and agent on the right. Fills its parent.
import type { JSX } from 'react';
import type { Message } from '@/types';
import { formatMessageTime } from './format';

const SENDER_LABEL: Record<Message['sender'], string | null> = {
  customer: null,
  bot: 'Asistente',
  agent: 'Tú',
};

export type ThreadMessage = Pick<
  Message,
  'id' | 'sender' | 'body' | 'created_at' | 'status' | 'error'
>;

export function MessageThread({ messages }: { messages: ThreadMessage[] }): JSX.Element {
  if (messages.length === 0) {
    return (
      <p className="flex flex-1 items-center justify-center text-[13px] text-neutral-400">
        Todavía no hay mensajes.
      </p>
    );
  }
  // column-reverse keeps the newest message in view without any script.
  return (
    <ol className="flex min-h-0 flex-1 flex-col-reverse gap-2.5 overflow-y-auto px-5 py-4">
      {[...messages].reverse().map((m) => {
        const mine = m.sender !== 'customer';
        const failed = m.status === 'failed';
        const label = SENDER_LABEL[m.sender];
        const bubble = failed
          ? 'bg-white text-neutral-900 ring-1 ring-red-500'
          : m.sender === 'agent'
            ? 'bg-sky-500 text-white'
            : mine
              ? 'bg-neutral-800 text-white'
              : 'bg-neutral-100 text-neutral-900';
        return (
          <li key={m.id} className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
            <div
              className={`max-w-[85%] whitespace-pre-wrap break-words rounded-[18px] px-3.5 py-2 text-[14px] leading-snug ${bubble}`}
            >
              {m.body}
            </div>
            <span className="mt-1 px-1 text-[11px] text-neutral-400">
              {label !== null ? `${label} · ` : ''}
              {formatMessageTime(m.created_at)}
            </span>
            {failed ? (
              <span
                role="alert"
                className="max-w-[85%] px-1 text-right text-[11px] font-medium text-red-600"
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
