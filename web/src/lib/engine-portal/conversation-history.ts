import {
  conversationMessageRowSchema,
  conversationStatusRowSchema,
  uuidSchema,
} from '@insurance-agent-platform/contracts';
import type { ClientConversation } from '@/lib/crm/whatsapp-timeline';
import type { PortalClient } from './client';
import type { PortalResult } from './result';

/** At most this many conversations per client are read; more would only slow the tab down. */
export const HISTORY_LIMIT = 10;

async function readConversation(
  client: PortalClient,
  tenantId: string,
  conversationId: string,
): Promise<PortalResult<ClientConversation>> {
  const [status, messages] = await Promise.all([
    client.read({
      view: 'conversation_status',
      schema: conversationStatusRowSchema,
      conversationId,
    }),
    client.read({
      view: 'conversation_messages',
      schema: conversationMessageRowSchema,
      conversationId,
    }),
  ]);
  if (!status.ok) return status;
  if (!messages.ok) return messages;
  const [row] = status.value;
  if (row === undefined) return { ok: false, error: 'not_found' };
  const scoped = [row, ...messages.value].every(
    (r) => r.tenant_id === tenantId && r.conversation_id === conversationId,
  );
  if (status.value.length !== 1 || !scoped) return { ok: false, error: 'invalid_data' };
  return { ok: true, value: { status: row, messages: messages.value } };
}

/**
 * The messages and state of the client's conversations, for the WhatsApp tab. Only messages and the
 * conversation state are read: the bot's captured data stays on the bot's full page.
 */
export async function loadConversationHistory(
  client: PortalClient,
  tenantId: string,
  conversationIds: readonly string[],
): Promise<PortalResult<ClientConversation[]>> {
  const ids = [...new Set(conversationIds)].filter((id) => uuidSchema.safeParse(id).success);
  const results = await Promise.all(
    ids.slice(0, HISTORY_LIMIT).map((id) => readConversation(client, tenantId, id)),
  );
  const conversations: ClientConversation[] = [];
  for (const result of results) {
    if (!result.ok) return result;
    conversations.push(result.value);
  }
  return { ok: true, value: conversations };
}
