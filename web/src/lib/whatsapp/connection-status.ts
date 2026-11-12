// Number health: Kapso project webhook events -> connection changes, and reasons in words for agents.
// Pure: no I/O, so node --test can run it. Payloads: docs.kapso.ai platform/webhooks/project-webhooks (v2).

export type ConnectionChange = {
  phoneNumberIds: string[];
  /** null = keep the current status, only record the reason. */
  status: "connected" | "disconnected" | null;
  reason: string | null;
};

export function parseKapsoProjectEvent(eventName: string | null, body: unknown): ConnectionChange | null {
  const root = obj(body);
  if (!root) return null;
  const event = eventName ?? str(root.event);
  const single = str(root.phone_number_id);
  const one = single ? [single] : [];
  const many = (Array.isArray(root.phone_numbers) ? root.phone_numbers : [])
    .map((n) => str(obj(n)?.id))
    .filter((id): id is string => Boolean(id));

  switch (event) {
    case "whatsapp.phone_number.disconnected":
      return change(one, "disconnected", str(obj(root.disconnection)?.reason) ?? "disconnected");
    case "whatsapp.phone_number.offboarded":
      return change(one, "disconnected", "offboarded");
    case "whatsapp.phone_number.deleted":
      return change(one, "disconnected", "deleted");
    case "whatsapp.phone_number.reconnected":
      return change(one, "connected", null);
    case "whatsapp.account.disabled":
      return change(many, "disconnected", "account_disabled");
    case "whatsapp.account.reinstated":
      return change(many, "connected", null);
    case "whatsapp.account.restricted":
      return change(many, null, "account_restricted");
    default:
      return null;
  }
}

function change(ids: string[], status: ConnectionChange["status"], reason: string | null): ConnectionChange | null {
  return ids.length ? { phoneNumberIds: ids, status, reason } : null;
}

const REASONS: Record<string, string> = {
  primary_inactivity: "No abriste WhatsApp Business en tu celular en unos 14 días.",
  companion_inactivity: "Un dispositivo vinculado a tu WhatsApp estuvo inactivo mucho tiempo.",
  user_re_registered: "WhatsApp se registró de nuevo en otro celular.",
  change_number: "Cambiaste el número de WhatsApp.",
  business_downgrade: "El número se pasó a WhatsApp normal. Regrésalo a WhatsApp Business.",
  account_disconnected: "Se desconectó desde WhatsApp Business o por una revisión de WhatsApp.",
  offboarded: "Se desconectó desde WhatsApp Business.",
  deleted: "El número se quitó de la conexión.",
  account_disabled: "WhatsApp bloqueó la cuenta. Pide una revisión en la app: Ajustes, Ayuda.",
  account_restricted: "WhatsApp limitó la cuenta. Algunos mensajes pueden no salir.",
  health_check: "WhatsApp reporta tu número como desconectado.",
};

/** The reason in plain words, or null when we have nothing better than "disconnected". */
export function connectionReasonText(reason: string | null | undefined): string | null {
  return (reason && REASONS[reason]) || null;
}

/** E.164 for Kapso's reconnect link ("+52 55 1234 5678" -> "+525512345678"), or null if it is not a phone number. */
export function toE164(display: string | null | undefined): string | null {
  const digits = (display ?? "").replace(/\D/g, "");
  return digits.length >= 8 && digits.length <= 15 ? `+${digits}` : null;
}

function obj(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : undefined;
}

function str(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}
