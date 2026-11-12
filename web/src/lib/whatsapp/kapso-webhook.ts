// Turns a Kapso webhook delivery into a pipeline event. Pure: no I/O.
// Event name comes from the X-Webhook-Event header. Imports use .ts so node --test can run it.
import type { AgentEcho, InboundMessage, MessageFailure } from "@/types";
import { describeSendError } from "./send-errors.ts";

export type KapsoEvent =
  | { kind: "inbound"; msg: InboundMessage }
  | { kind: "echo"; echo: AgentEcho }
  | { kind: "failed"; failure: MessageFailure }
  | null;

/** One delivery can carry many messages when buffering is on: { batch: true, data: [...] }. */
export function parseKapsoDelivery(eventName: string | null, body: unknown): NonNullable<KapsoEvent>[] {
  const root = obj(body);
  const items = root?.batch === true && Array.isArray(root.data) ? root.data : [body];
  return items.map((item) => parseKapsoEvent(eventName, item)).filter((e): e is NonNullable<KapsoEvent> => e !== null);
}

export function parseKapsoEvent(eventName: string | null, body: unknown): KapsoEvent {
  const root = obj(body);
  if (!root || root.batch === true) return null;

  const message = obj(root.message);
  const kapso = obj(message?.kapso);
  const conversation = obj(root.conversation);
  const phoneNumberId = str(root.phone_number_id);
  if (!message || !phoneNumberId) return null;
  const providerMessageId = str(message.id);

  if (eventName === "whatsapp.message.failed") {
    if (!providerMessageId) return null;
    return { kind: "failed", failure: { providerMessageId, error: describeSendError(lastStatusError(kapso)) } };
  }
  if (eventName !== "whatsapp.message.received" && eventName !== "whatsapp.message.sent") return null;

  const content = readContent(message);
  if (!content) return null;
  const outbound = str(kapso?.direction) === "outbound";

  if (eventName === "whatsapp.message.sent") {
    // Only messages the agent typed in the WhatsApp Business app. Messages we sent through the API are ignored.
    if (!outbound || str(kapso?.origin) !== "business_app") return null;
    const to = str(message.to) ?? str(conversation?.phone_number);
    if (!to) return null;
    return { kind: "echo", echo: { phoneNumberId, to, text: content.text, providerMessageId } };
  }

  if (outbound) return null;
  // Chats imported when the agent connected are old: never answer them.
  if (str(kapso?.origin) === "history_sync") return null;
  const from = str(message.from) ?? str(conversation?.phone_number);
  if (!from) return null;
  const contactName = str(conversation?.contact_name);
  return {
    kind: "inbound",
    msg: { phoneNumberId, from, text: content.text, kind: content.kind, contactName, providerMessageId },
  };
}

/**
 * What the customer sent. Text and button taps go to the bot; anything else becomes a short note for the agent
 * (the bot never reads it). Reactions are dropped.
 */
function readContent(message: Record<string, unknown>): { text: string; kind: "text" | "media" } | null {
  const type = str(message.type) ?? "text";
  const media = (label: string, extra?: string) => ({ text: extra ? `${label} ${extra}` : label, kind: "media" as const });
  const part = obj(message[type]);

  switch (type) {
    case "text": {
      const body = str(obj(message.text)?.body) ?? str(obj(message.kapso)?.content);
      return body ? { text: body, kind: "text" } : null;
    }
    case "interactive": {
      const title = str(obj(part?.button_reply)?.title) ?? str(obj(part?.list_reply)?.title);
      return title ? { text: title, kind: "text" } : media("[Formulario]");
    }
    case "button": {
      const text = str(part?.text) ?? str(part?.payload);
      return text ? { text, kind: "text" } : null;
    }
    case "reaction":
      return null;
    case "image":
      return media("[Foto]", str(part?.caption));
    case "video":
      return media("[Video]", str(part?.caption));
    case "document":
      return media("[Documento]", str(part?.filename) ?? str(part?.caption));
    case "audio":
      return media("[Audio]", str(obj(obj(message.kapso)?.transcript)?.text));
    case "sticker":
      return media("[Sticker]");
    case "location":
      return media("[Ubicación]", str(part?.name) ?? str(part?.address));
    case "contacts":
      return media("[Contacto]");
    default:
      return media("[Mensaje no compatible]");
  }
}

/** Meta's error for a failed delivery: the last status entry that carries errors. */
function lastStatusError(kapso: Record<string, unknown> | undefined): { code?: string | number; detail?: string } {
  const statuses = Array.isArray(kapso?.statuses) ? kapso.statuses : [];
  for (let i = statuses.length - 1; i >= 0; i--) {
    const errors = obj(statuses[i])?.errors;
    const first = Array.isArray(errors) ? obj(errors[0]) : undefined;
    if (first) {
      const code = typeof first.code === "number" || typeof first.code === "string" ? first.code : undefined;
      return { code, detail: str(first.message) ?? str(first.title) };
    }
  }
  return {};
}

function obj(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : undefined;
}

function str(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}
