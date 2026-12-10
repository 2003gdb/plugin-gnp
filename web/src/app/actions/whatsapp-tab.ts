'use server';

import { mayRoleSend } from '@insurance-agent-platform/contracts';
import { viewAsPortalSession } from '@/lib/admin/view-as-portal';
import { getCurrentAgent } from '@/lib/auth';
import type { ClientConversation } from '@/lib/crm/whatsapp-timeline';
import { loadConversationHistory } from '@/lib/engine-portal/conversation-history';
import type { PortalResult } from '@/lib/engine-portal/result';
import { enginePortalSession } from '@/lib/engine-portal/server';
import { createClient } from '@/lib/supabase/server';
import { logger } from '@/platform/logger';
import type { ActionResult } from '@/types';

export interface WhatsAppHistory {
  readonly conversations: ClientConversation[];
  /** Pausing and replying are allowed for this session (never in an admin's "ver como"). */
  readonly canControl: boolean;
}

/** The client's WhatsApp messages across their bot conversations; `viewAs` reads as that agent. */
export async function loadWhatsAppHistory(
  conversationIds: readonly string[],
  viewAs?: string,
): Promise<PortalResult<WhatsAppHistory>> {
  const session =
    viewAs === undefined ? await enginePortalSession() : await viewAsPortalSession(viewAs);
  if (!session.ok) return session;
  const { client, tenantId, role, actionsConfigured } = session.value;
  const conversations = await loadConversationHistory(client, tenantId, conversationIds);
  if (!conversations.ok) {
    if (conversations.error !== 'mfa')
      logger.error('whatsapp_history_failed', { error: conversations.error });
    return conversations;
  }
  return {
    ok: true,
    value: {
      conversations: conversations.value,
      canControl: viewAs === undefined && actionsConfigured && mayRoleSend(role, 'pause_assistant'),
    },
  };
}

/** When the signed-in agent said they want the WhatsApp assistant, or null. */
export async function readWhatsappInterest(): Promise<ActionResult<string | null>> {
  const agent = await getCurrentAgent();
  if (agent === null) return { ok: false, error: 'Tu sesión terminó. Vuelve a entrar.' };
  return { ok: true, data: agent.whatsapp_interest_at ?? null };
}

/** Records the agent's interest once; clicking again keeps the first date. */
export async function markWhatsappInterest(): Promise<ActionResult<string>> {
  const agent = await getCurrentAgent();
  if (agent === null) return { ok: false, error: 'Tu sesión terminó. Vuelve a entrar.' };
  const existing = agent.whatsapp_interest_at ?? null;
  if (existing !== null) return { ok: true, data: existing };
  const at = new Date().toISOString();
  const db = await createClient();
  const result = await db.from('agents').update({ whatsapp_interest_at: at }).eq('id', agent.id);
  if (result.error !== null) {
    logger.error('mark_whatsapp_interest_failed', { code: result.error.code });
    return { ok: false, error: 'No se pudo guardar. Intenta de nuevo.' };
  }
  return { ok: true, data: at };
}
