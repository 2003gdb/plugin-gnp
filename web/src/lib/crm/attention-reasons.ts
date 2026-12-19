// Why a bot conversation needs César, for the "Por atender" tab. Shared by the server (which sorts the
// conversations) and the screen (labels). Labels stay short: the screen explains nothing.
import type { ConversationStatusRow } from '@insurance-agent-platform/contracts';
import type { PortalIssue } from '@/lib/engine-portal/result';

/** The CRM shows the second-factor prompt only in the bot's own screens. */
export function crmAttentionIssue(issue: PortalIssue | undefined): PortalIssue | undefined {
  return issue === 'mfa' ? undefined : issue;
}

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

/** Exact international digits only; neither a country nor a legacy mobile prefix is inferred. */
export function phoneKey(phone: string | null): string | null {
  const digits = (phone ?? '').replace(/\D/gu, '');
  return /^[1-9]\d{10,14}$/u.test(digits) ? digits : null;
}

/** One row of the "Por atender" tab: why it is there and since when the customer waits. */
export interface AttentionInfo {
  readonly reason: Reason;
  /** The customer's last message (ISO), or null when the engine has none. */
  readonly since: string | null;
  /** A virtual case row opens this case directly; it is not a saved contact or identity link. */
  readonly conversationId?: string | undefined;
}
