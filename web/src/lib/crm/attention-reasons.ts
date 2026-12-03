// Why a bot conversation needs César, for the "Por atender" tab. Shared by the server (which sorts the
// conversations) and the screen (labels). Labels stay short: the screen explains nothing.
import type { ConversationStatusRow } from '@insurance-agent-platform/contracts';

/** In order of priority: a conversation that matches two gets the first one. */
export const REASONS = ['te_busca', 'cotizar', 'pausa'] as const;
export type Reason = (typeof REASONS)[number];

export const REASON_LABEL: Readonly<Record<Reason, string>> = {
  te_busca: 'Te busca',
  cotizar: 'Por cotizar',
  pausa: 'Bot en pausa',
};

/** Why César has to step in, or null when the bot is handling it (or it is closed). */
export function reasonOf(
  row: Pick<ConversationStatusRow, 'crm_stage' | 'situation'>,
): Reason | null {
  // The customer asked for a person, or reported a claim.
  if (row.crm_stage === 'requiere_agente') return 'te_busca';
  // The bot collected everything: César quotes.
  if (row.crm_stage === 'listo') return 'cotizar';
  // Nobody answers the customer while the bot is paused.
  if (row.situation === 'paused' && row.crm_stage !== 'cerrado') return 'pausa';
  return null;
}

/** Last 10 digits of a phone: the same person whether WhatsApp writes 52…, 521… or the bare number. */
export function phoneKey(phone: string | null): string | null {
  const digits = (phone ?? '').replace(/\D/gu, '');
  return digits.length >= 10 ? digits.slice(-10) : null;
}

/** The bot's stage of each phone's newest conversation, by phone key. */
export function stagesByPhone(
  cases: readonly Pick<
    ConversationStatusRow,
    'customer_whatsapp' | 'crm_stage' | 'last_customer_message_at'
  >[],
): Map<string, ConversationStatusRow['crm_stage']> {
  const at = (iso: string | null): number => (iso === null ? 0 : Date.parse(iso));
  const newest = new Map<string, (typeof cases)[number]>();
  for (const row of cases) {
    const key = phoneKey(row.customer_whatsapp);
    if (key === null) continue;
    const seen = newest.get(key);
    if (seen === undefined || at(row.last_customer_message_at) > at(seen.last_customer_message_at))
      newest.set(key, row);
  }
  return new Map([...newest].map(([key, row]) => [key, row.crm_stage]));
}

/** One row of the "Por atender" tab: why it is there and since when the customer waits. */
export interface AttentionInfo {
  readonly reason: Reason;
  /** The customer's last message (ISO), or null when the engine has none. */
  readonly since: string | null;
}
