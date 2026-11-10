// Turns a Kapso webhook delivery into a pipeline event. Pure: no I/O.
// Event name comes from the X-Webhook-Event header. Only `import type` so node --test can run it.
import type { AgentEcho, InboundMessage } from "@/types";

export type KapsoEvent = { kind: "inbound"; msg: InboundMessage } | { kind: "echo"; echo: AgentEcho } | null;

/** One delivery can carry many messages when buffering is on: { batch: true, data: [...] }. */
export function parseKapsoDelivery(eventName: string | null, body: unknown): NonNullable<KapsoEvent>[] {
  const root = obj(body);
  const items = root?.batch === true && Array.isArray(root.data) ? root.data : [body];
  return items.map((item) => parseKapsoEvent(eventName, item)).filter((e): e is NonNullable<KapsoEvent> => e !== null);
}

export function parseKapsoEvent(eventName: string | null, body: unknown): KapsoEvent {
  const root = obj(body);
  if (!root || root.batch === true) return null;
  if (eventName !== "whatsapp.message.received" && eventName !== "whatsapp.message.sent") return null;

  const message = obj(root.message);
  const kapso = obj(message?.kapso);
  const conversation = obj(root.conversation);
  const phoneNumberId = str(root.phone_number_id);
  if (!message || !phoneNumberId) return null;

  const text = str(message.type) === "text" ? str(obj(message.text)?.body) : str(kapso?.content);
  if (!text) return null;
  const providerMessageId = str(message.id);
  const outbound = str(kapso?.direction) === "outbound";

  if (eventName === "whatsapp.message.sent") {
    // Only messages the agent typed in the WhatsApp Business app. Messages we sent through the API are ignored.
    if (!outbound || str(kapso?.origin) !== "business_app") return null;
    const to = str(message.to) ?? str(conversation?.phone_number);
    if (!to) return null;
    return { kind: "echo", echo: { phoneNumberId, to, text, providerMessageId } };
  }

  if (outbound) return null;
  const from = str(message.from) ?? str(conversation?.phone_number);
  if (!from) return null;
  const contactName = str(conversation?.contact_name);
  return { kind: "inbound", msg: { phoneNumberId, from, text, contactName, providerMessageId } };
}

function obj(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : undefined;
}

function str(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}
