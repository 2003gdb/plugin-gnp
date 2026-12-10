// The client's WhatsApp history as chat bubbles: customer on the left, assistant and agent on the right,
// a thin divider where a new conversation starts.
import type { JSX } from 'react';
import type { ConversationMessageRow } from '@insurance-agent-platform/contracts';
import type { TimelineItem } from '@/lib/crm/whatsapp-timeline';

const when = new Intl.DateTimeFormat('es-MX', {
  timeZone: 'America/Mexico_City',
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
});
const day = new Intl.DateTimeFormat('es-MX', {
  timeZone: 'America/Mexico_City',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

const AUTHOR: Record<ConversationMessageRow['author'], string> = {
  customer: 'Cliente',
  assistant: 'Asistente',
  agent: 'Tú',
};

function text(message: ConversationMessageRow): string {
  if (message.body_text !== null) return message.body_text;
  return message.redactions.includes('unspecified')
    ? 'Contenido oculto por dato sensible'
    : 'Archivo sin texto';
}

function Bubble({ message }: { message: ConversationMessageRow }): JSX.Element {
  const mine = message.author !== 'customer';
  return (
    <li className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
      <div
        className={`max-w-[85%] rounded-2xl px-3 py-2 text-[14px] ${
          mine ? 'bg-emerald-50 text-neutral-900' : 'bg-neutral-100 text-neutral-900'
        }`}
      >
        <p className="whitespace-pre-wrap break-words">{text(message)}</p>
        <p className="mt-1 text-[11px] text-neutral-500">
          {AUTHOR[message.author]} · {when.format(new Date(message.created_at))}
          {message.delivery_status === 'failed' ? (
            <span className="font-medium text-red-700"> · No enviado</span>
          ) : null}
        </p>
      </div>
    </li>
  );
}

export function WhatsAppMessages({ items }: { items: readonly TimelineItem[] }): JSX.Element {
  return (
    <ol aria-label="Mensajes de WhatsApp" className="space-y-2">
      {items.map((item) =>
        item.kind === 'divider' ? (
          <li
            key={item.key}
            className="flex items-center gap-3 py-2 text-[11px] text-neutral-400"
            aria-label={`Nueva conversación, ${day.format(new Date(item.at))}`}
          >
            <span className="h-px flex-1 bg-neutral-200" />
            Nueva conversación · {day.format(new Date(item.at))}
            <span className="h-px flex-1 bg-neutral-200" />
          </li>
        ) : (
          <Bubble key={item.key} message={item.message} />
        ),
      )}
    </ol>
  );
}
