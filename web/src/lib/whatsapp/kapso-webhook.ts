// Turns a Kapso webhook delivery into a pipeline event. No I/O besides a warning log for a message
// it has to drop. Event name comes from the X-Webhook-Event header.
import { logger } from '@/platform/logger';
import type { AgentEcho, InboundMessage, MessageFailure } from '@/types';
import { toList, toRecord, toText } from './payload.ts';
import { describeSendError, type ErrorBody } from './send-errors.ts';

export type KapsoEvent =
  | { kind: 'inbound'; msg: InboundMessage }
  | { kind: 'echo'; echo: AgentEcho }
  | { kind: 'failed'; failure: MessageFailure }
  | null;

/** The parts of one message delivery every event reads. */
interface Delivery {
  phoneNumberId: string;
  message: Record<string, unknown>;
  kapso: Record<string, unknown> | undefined;
  conversation: Record<string, unknown> | undefined;
  providerMessageId: string | undefined;
}

interface Content {
  text: string;
  kind: 'text' | 'media';
}

/** One delivery can carry many messages when buffering is on: { batch: true, data: [...] }. */
export function parseKapsoDelivery(
  eventName: string | null,
  body: unknown,
): NonNullable<KapsoEvent>[] {
  const root = toRecord(body);
  const items = root?.['batch'] === true ? toList(root['data']) : [body];
  return items
    .map((item) => parseKapsoEvent(eventName, item))
    .filter((e): e is NonNullable<KapsoEvent> => e !== null);
}

export function parseKapsoEvent(eventName: string | null, body: unknown): KapsoEvent {
  const delivery = readDelivery(body);
  if (delivery === undefined) return null;
  if (eventName === 'whatsapp.message.failed') return failedEvent(delivery);
  if (eventName === 'whatsapp.message.sent') return echoEvent(delivery);
  if (eventName === 'whatsapp.message.received') return inboundEvent(delivery);
  return null;
}

function readDelivery(body: unknown): Delivery | undefined {
  const root = toRecord(body);
  if (root === undefined || root['batch'] === true) return undefined;
  const message = toRecord(root['message']);
  const phoneNumberId = toText(root['phone_number_id']);
  if (message === undefined || phoneNumberId === undefined) return undefined;
  return {
    phoneNumberId,
    message,
    kapso: toRecord(message['kapso']),
    conversation: toRecord(root['conversation']),
    providerMessageId: toText(message['id']),
  };
}

function failedEvent(d: Delivery): KapsoEvent {
  if (d.providerMessageId === undefined) return null;
  return {
    kind: 'failed',
    failure: {
      providerMessageId: d.providerMessageId,
      error: describeSendError(lastStatusError(d.kapso)),
    },
  };
}

/** Only messages the agent typed in the WhatsApp Business app. Messages we sent through the API are ignored. */
function echoEvent(d: Delivery): KapsoEvent {
  const content = readContent(d.message);
  if (content === null || !isOutbound(d) || toText(d.kapso?.['origin']) !== 'business_app')
    return null;
  const to = toText(d.message['to']) ?? toText(d.conversation?.['phone_number']);
  if (to === undefined) return null;
  const echo: AgentEcho = { phoneNumberId: d.phoneNumberId, to, text: content.text };
  return { kind: 'echo', echo: withMessageId(echo, d.providerMessageId) };
}

function inboundEvent(d: Delivery): KapsoEvent {
  const content = readContent(d.message);
  if (content === null || isOutbound(d)) return null;
  // Chats imported when the agent connected are old: never answer them.
  if (toText(d.kapso?.['origin']) === 'history_sync') return null;
  const from = customerPhone(d);
  if (from === undefined) return null;
  const contactName = toText(d.conversation?.['contact_name']);
  const msg: InboundMessage = {
    phoneNumberId: d.phoneNumberId,
    from,
    text: content.text,
    kind: content.kind,
    ...(contactName === undefined ? {} : { contactName }),
  };
  return { kind: 'inbound', msg: withMessageId(msg, d.providerMessageId) };
}

/**
 * The customer's phone. Without one (the customer turned on WhatsApp usernames and only a BSUID came)
 * the message is dropped and logged: the pipeline keys contacts by phone, while the server identifies
 * customers by BSUID (ADR 0009).
 */
function customerPhone(d: Delivery): string | undefined {
  const from = toText(d.message['from']) ?? toText(d.conversation?.['phone_number']);
  if (from !== undefined) return from;
  const bsuid =
    toText(d.message['business_scoped_user_id']) ??
    toText(d.conversation?.['business_scoped_user_id']);
  logger.warn('kapso_inbound_without_phone', {
    phoneNumberId: d.phoneNumberId,
    providerMessageId: d.providerMessageId ?? null,
    hasBsuid: bsuid !== undefined,
  });
  return undefined;
}

function isOutbound(d: Delivery): boolean {
  return toText(d.kapso?.['direction']) === 'outbound';
}

function withMessageId<T extends { providerMessageId?: string }>(
  event: T,
  providerMessageId: string | undefined,
): T {
  return providerMessageId === undefined ? event : { ...event, providerMessageId };
}

type Reader = (
  message: Record<string, unknown>,
  part: Record<string, unknown> | undefined,
) => Content | null;

function asText(text: string | undefined): Content | null {
  return text === undefined ? null : { text, kind: 'text' };
}

function media(label: string, extra?: string): Content {
  return { text: extra === undefined ? label : `${label} ${extra}`, kind: 'media' };
}

/** Text and button taps go to the bot; anything else becomes a short note for the agent. Reactions are dropped. */
const READERS: ReadonlyMap<string, Reader> = new Map<string, Reader>([
  [
    'text',
    (message) =>
      asText(
        toText(toRecord(message['text'])?.['body']) ??
          toText(toRecord(message['kapso'])?.['content']),
      ),
  ],
  [
    'interactive',
    (_message, part) =>
      asText(
        toText(toRecord(part?.['button_reply'])?.['title']) ??
          toText(toRecord(part?.['list_reply'])?.['title']),
      ) ?? media('[Formulario]'),
  ],
  ['button', (_message, part) => asText(toText(part?.['text']) ?? toText(part?.['payload']))],
  ['reaction', () => null],
  ['image', (_message, part) => media('[Foto]', toText(part?.['caption']))],
  ['video', (_message, part) => media('[Video]', toText(part?.['caption']))],
  [
    'document',
    (_message, part) =>
      media('[Documento]', toText(part?.['filename']) ?? toText(part?.['caption'])),
  ],
  [
    'audio',
    (message) =>
      media('[Audio]', toText(toRecord(toRecord(message['kapso'])?.['transcript'])?.['text'])),
  ],
  ['sticker', () => media('[Sticker]')],
  [
    'location',
    (_message, part) => media('[Ubicación]', toText(part?.['name']) ?? toText(part?.['address'])),
  ],
  ['contacts', () => media('[Contacto]')],
]);

/** What the customer sent, or null when there is nothing to keep (the bot never reads media notes). */
function readContent(message: Record<string, unknown>): Content | null {
  const type = toText(message['type']) ?? 'text';
  const reader = READERS.get(type);
  if (reader === undefined) return media('[Mensaje no compatible]');
  return reader(message, toRecord(message[type]));
}

/** Meta's error for a failed delivery: the last status entry that carries errors. */
function lastStatusError(kapso: Record<string, unknown> | undefined): ErrorBody {
  for (const status of toList(kapso?.['statuses']).toReversed()) {
    const first = toRecord(toList(toRecord(status)?.['errors'])[0]);
    if (first !== undefined) {
      const code = first['code'];
      return {
        code: typeof code === 'number' || typeof code === 'string' ? code : undefined,
        detail: toText(first['message']) ?? toText(first['title']),
      };
    }
  }
  return {};
}
