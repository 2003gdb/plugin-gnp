// Number health: Kapso project webhook events -> connection changes, and reasons in words for agents.
// Pure: no I/O. Payloads: docs.kapso.ai platform/webhooks/project-webhooks (v2).
import { toList, toRecord, toText } from './payload.ts';

export interface ConnectionChange {
  phoneNumberIds: string[];
  /** null = keep the current status, only record the reason. */
  status: 'connected' | 'disconnected' | null;
  reason: string | null;
}

/** What one event does: which numbers it names, the new status and why. */
interface EventRule {
  numbers: 'one' | 'many';
  status: ConnectionChange['status'];
  reason: (root: Record<string, unknown>) => string | null;
}

const RULES: ReadonlyMap<string, EventRule> = new Map<string, EventRule>([
  [
    'whatsapp.phone_number.disconnected',
    {
      numbers: 'one',
      status: 'disconnected',
      reason: (root) => toText(toRecord(root['disconnection'])?.['reason']) ?? 'disconnected',
    },
  ],
  [
    'whatsapp.phone_number.offboarded',
    { numbers: 'one', status: 'disconnected', reason: () => 'offboarded' },
  ],
  [
    'whatsapp.phone_number.deleted',
    { numbers: 'one', status: 'disconnected', reason: () => 'deleted' },
  ],
  [
    'whatsapp.phone_number.reconnected',
    { numbers: 'one', status: 'connected', reason: () => null },
  ],
  [
    'whatsapp.account.disabled',
    { numbers: 'many', status: 'disconnected', reason: () => 'account_disabled' },
  ],
  ['whatsapp.account.reinstated', { numbers: 'many', status: 'connected', reason: () => null }],
  [
    'whatsapp.account.restricted',
    { numbers: 'many', status: null, reason: () => 'account_restricted' },
  ],
]);

export function parseKapsoProjectEvent(
  eventName: string | null,
  body: unknown,
): ConnectionChange | null {
  const root = toRecord(body);
  if (root === undefined) return null;
  const event = eventName ?? toText(root['event']);
  const rule = event === undefined ? undefined : RULES.get(event);
  if (rule === undefined) return null;
  const ids = rule.numbers === 'one' ? singleNumber(root) : accountNumbers(root);
  if (ids.length === 0) return null;
  return { phoneNumberIds: ids, status: rule.status, reason: rule.reason(root) };
}

function singleNumber(root: Record<string, unknown>): string[] {
  const id = toText(root['phone_number_id']);
  return id === undefined ? [] : [id];
}

function accountNumbers(root: Record<string, unknown>): string[] {
  return toList(root['phone_numbers'])
    .map((n) => toText(toRecord(n)?.['id']))
    .filter((id): id is string => id !== undefined);
}

const REASONS: ReadonlyMap<string, string> = new Map([
  ['primary_inactivity', 'No abriste WhatsApp Business en tu celular en unos 14 días.'],
  ['companion_inactivity', 'Un dispositivo vinculado a tu WhatsApp estuvo inactivo mucho tiempo.'],
  ['user_re_registered', 'WhatsApp se registró de nuevo en otro celular.'],
  ['change_number', 'Cambiaste el número de WhatsApp.'],
  ['business_downgrade', 'El número se pasó a WhatsApp normal. Regrésalo a WhatsApp Business.'],
  ['account_disconnected', 'Se desconectó desde WhatsApp Business o por una revisión de WhatsApp.'],
  ['offboarded', 'Se desconectó desde WhatsApp Business.'],
  ['deleted', 'El número se quitó de la conexión.'],
  ['account_disabled', 'WhatsApp bloqueó la cuenta. Pide una revisión en la app: Ajustes, Ayuda.'],
  ['account_restricted', 'WhatsApp limitó la cuenta. Algunos mensajes pueden no salir.'],
  ['health_check', 'WhatsApp reporta tu número como desconectado.'],
]);

/** The reason in plain words, or null when we have nothing better than "disconnected". */
export function connectionReasonText(reason: string | null | undefined): string | null {
  if (reason === null || reason === undefined) return null;
  return REASONS.get(reason) ?? null;
}

/**
 * "Conectar" and "Reconectar" show only while the agent has no working number. Both send the agent to
 * Meta's window, and an agent whose number we connected for them (2026-11-21, César) must not start a
 * second connection with their own Facebook.
 */
export function canStartConnection(status: string | null | undefined): boolean {
  return status !== 'connected';
}

/** E.164 for Kapso's reconnect link ("+52 55 1234 5678" -> "+525512345678"), or null if it is not a phone number. */
export function toE164(display: string | null | undefined): string | null {
  const digits = (display ?? '').replace(/\D/g, '');
  return digits.length >= 8 && digits.length <= 15 ? `+${digits}` : null;
}
