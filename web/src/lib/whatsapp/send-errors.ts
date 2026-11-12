// Turns Kapso / Meta send failures into short Spanish text for agents. Pure: no I/O, so node --test can run it.

/** The parts of a failed call we look at. KapsoError (kapso-api.ts) has this shape. */
export type SendFailure = { status?: number; code?: string | number; detail?: string; message?: string };

const WINDOW_TEXT = "24-hour window";

export const SEND_ERRORS = {
  window: "Pasaron más de 24 horas desde el último mensaje del cliente. WhatsApp no deja responder hasta que vuelva a escribir.",
  credits: "No hay saldo para enviar mensajes. Avisa al administrador.",
  rate: "Demasiados mensajes seguidos. Intenta en un minuto.",
  recipient: "Este número no puede recibir mensajes de WhatsApp.",
  timeout: "WhatsApp tardó demasiado. Intenta de nuevo.",
  notConnected: "Tu WhatsApp no está conectado.",
  other: "No se pudo enviar. Intenta de nuevo.",
} as const;

/** Kapso errors come flat ({error: "text", code: "x"}) or in Meta's envelope ({error: {message, code}}). */
export function parseErrorBody(text: string): { code?: string | number; detail?: string } {
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return { detail: text.slice(0, 300) || undefined };
  }
  if (!body || typeof body !== "object") return {};
  const root = body as Record<string, unknown>;
  const err = root.error;
  if (typeof err === "string") return { code: codeOf(root.code), detail: err };
  if (err && typeof err === "object") {
    const meta = err as Record<string, unknown>;
    return { code: codeOf(meta.code), detail: typeof meta.message === "string" ? meta.message : undefined };
  }
  return { code: codeOf(root.code), detail: typeof root.message === "string" ? root.message : undefined };
}

/** Plain Spanish reason for any send failure (KapsoError, a delivery error from a webhook, or anything else). */
export function describeSendError(error: unknown): string {
  if (!error || typeof error !== "object") return SEND_ERRORS.other;
  const e = error as SendFailure;
  const code = e.code === undefined ? undefined : String(e.code);

  if (code === "131047" || e.detail?.includes(WINDOW_TEXT)) return SEND_ERRORS.window;
  if (e.status === 402 || code === "131042") return SEND_ERRORS.credits;
  if (e.status === 429 || code === "130429" || code === "131056") return SEND_ERRORS.rate;
  if (code === "131026" || code === "133010") return SEND_ERRORS.recipient;
  if (code === "timeout") return SEND_ERRORS.timeout;
  if (e.message === SEND_ERRORS.notConnected) return SEND_ERRORS.notConnected;
  return SEND_ERRORS.other;
}

function codeOf(value: unknown): string | number | undefined {
  return typeof value === "string" || typeof value === "number" ? value : undefined;
}
