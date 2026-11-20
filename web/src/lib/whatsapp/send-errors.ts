// Turns Kapso / Meta send failures into short Spanish text for agents. Pure: no I/O.
import { z } from 'zod';
import { toRecord } from './payload.ts';

/** The parts of a failed call we look at. KapsoError (kapso-api.ts) has this shape. */
export interface SendFailure {
  status?: number | undefined;
  code?: string | number | undefined;
  detail?: string | undefined;
  message?: string | undefined;
}

/** What an error body says: Kapso's or Meta's code and the error text. */
export interface ErrorBody {
  code?: string | number | undefined;
  detail?: string | undefined;
}

const WINDOW_TEXT = '24-hour window';

export const SEND_ERRORS = {
  window:
    'Pasaron más de 24 horas desde el último mensaje del cliente. WhatsApp no deja responder hasta que vuelva a escribir.',
  credits: 'No hay saldo para enviar mensajes. Avisa al administrador.',
  rate: 'Demasiados mensajes seguidos. Intenta en un minuto.',
  recipient: 'Este número no puede recibir mensajes de WhatsApp.',
  timeout: 'WhatsApp tardó demasiado. Intenta de nuevo.',
  notConnected: 'Tu WhatsApp no está conectado.',
  other: 'No se pudo enviar. Intenta de nuevo.',
} as const;

/** Kapso errors come flat ({error: "text", code: "x"}) or in Meta's envelope ({error: {message, code}}). */
export function parseErrorBody(text: string): ErrorBody {
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return { detail: text === '' ? undefined : text.slice(0, 300) };
  }
  const root = toRecord(body);
  if (root === undefined) return {};
  const err = root['error'];
  if (typeof err === 'string') return { code: codeOf(root['code']), detail: err };
  const meta = toRecord(err);
  if (meta !== undefined) return { code: codeOf(meta['code']), detail: textOf(meta['message']) };
  return { code: codeOf(root['code']), detail: textOf(root['message']) };
}

const failureSchema = z.object({
  status: z.number().optional().catch(undefined),
  code: z.union([z.string(), z.number()]).optional().catch(undefined),
  detail: z.string().optional().catch(undefined),
  message: z.string().optional().catch(undefined),
});

interface Failure {
  status: number | undefined;
  code: string | undefined;
  detail: string | undefined;
  message: string | undefined;
}

/** First match wins; anything that matches none is SEND_ERRORS.other. */
const RULES: readonly { matches: (f: Failure) => boolean; text: string }[] = [
  {
    matches: (f) => f.code === '131047' || f.detail?.includes(WINDOW_TEXT) === true,
    text: SEND_ERRORS.window,
  },
  { matches: (f) => f.status === 402 || f.code === '131042', text: SEND_ERRORS.credits },
  {
    matches: (f) => f.status === 429 || f.code === '130429' || f.code === '131056',
    text: SEND_ERRORS.rate,
  },
  { matches: (f) => f.code === '131026' || f.code === '133010', text: SEND_ERRORS.recipient },
  { matches: (f) => f.code === 'timeout', text: SEND_ERRORS.timeout },
  { matches: (f) => f.message === SEND_ERRORS.notConnected, text: SEND_ERRORS.notConnected },
];

/** Plain Spanish reason for any send failure (KapsoError, a delivery error from a webhook, or anything else). */
export function describeSendError(error: unknown): string {
  const parsed = failureSchema.safeParse(error);
  if (!parsed.success) return SEND_ERRORS.other;
  const { status, code, detail, message } = parsed.data;
  const failure: Failure = {
    status,
    code: code === undefined ? undefined : String(code),
    detail,
    message,
  };
  return RULES.find((rule) => rule.matches(failure))?.text ?? SEND_ERRORS.other;
}

function codeOf(value: unknown): string | number | undefined {
  return typeof value === 'string' || typeof value === 'number' ? value : undefined;
}

function textOf(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined;
}
