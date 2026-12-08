import 'server-only';

// "Ver como": an allowed admin, signed in with MFA on their own account, sees another agent's clients
// list and panels exactly as the agent does, read with the service client. Never the agent's password or
// session. Every view is logged; edits of people, cars and policies go through portfolio-actions.ts,
// which record the admin as their author.
import type { AttentionQueue } from '@/lib/crm/attention-queue';
import {
  loadAttentionQueue,
  loadCarrierPolicySnapshot,
  toBotCaseRows,
} from '@/lib/crm/attention-queue-data';
import {
  contactLinks,
  queryClientRecord,
  queryClients,
  queryInsurers,
  type ClientDetail,
  type ClientPage,
} from '@/lib/crm/clients-data';
import { loadAttention, type Attention } from '@/lib/crm/attention';
import type { AttentionFilter, ListQuery } from '@/lib/crm/list-query';
import { createAdminClient } from '@/lib/supabase/admin';
import { logger } from '@/platform/logger';
import { ISSUE_TEXT } from '@/lib/engine-portal/result';
import { notFound } from 'next/navigation';
import type { Database } from '@/types/database';
import { isUuid, requireAdmin } from './admins';
import { viewAsPortalSession } from './view-as-portal';

export async function viewedAgent(
  adminId: string,
  agentId: string,
): Promise<{ name: string; email: string } | null> {
  if (!isUuid(agentId)) return null;
  const { data, error } = await createAdminClient()
    .from('agents')
    .select('name, email')
    .eq('id', agentId)
    .maybeSingle();
  if (error !== null) {
    logger.error('admin_view_agent_failed', { error });
    throw new Error('No se pudo cargar el agente.');
  }
  if (data !== null) logger.info('admin_view_as', { adminId, agentId });
  return data;
}

/** One page of the agent's clients, with the same filters and search as the agent's own list. */
export async function viewedClients(
  agentId: string,
  query: ListQuery,
  offset: number,
): Promise<ClientPage> {
  const carrierSnapshot = await loadCarrierPolicySnapshot(agentId);
  return queryClients(createAdminClient(), agentId, { query, offset, carrierSnapshot });
}

export function viewedInsurers(agentId: string): Promise<string[]> {
  return queryInsurers(createAdminClient(), agentId);
}

/** The agent's "Por atender" counts and, with a filter, its rows (new people become prospects). */
export async function viewedAttention(
  agentId: string,
  filter: AttentionFilter | null,
): Promise<Attention> {
  return loadAttention({
    db: createAdminClient(),
    agentId,
    session: await viewAsPortalSession(agentId),
    filter,
  });
}

/** The agent's Momento 2 attention queue in admin "ver como" (read-only). */
export async function viewedAttentionQueue(
  agentId: string,
  attention: Attention,
): Promise<AttentionQueue> {
  const botCases = toBotCaseRows(attention);
  const hasBotEngine =
    botCases.length > 0 || Object.values(attention.counts).some((count) => count > 0);
  return loadAttentionQueue(agentId, { hasBotEngine, botCases });
}

/** The agent's client panel, with the agent's linked cases (read only). Commercial edits stay with the agent. */
export async function viewedClient(
  adminId: string,
  agentId: string,
  id: string,
): Promise<ClientDetail | null> {
  if (!isUuid(id)) return null;
  const [record, session] = await Promise.all([
    queryClientRecord(createAdminClient(), agentId, id),
    viewAsPortalSession(agentId),
  ]);
  if (record === null) return null;
  logger.info('admin_view_client', { adminId, agentId, contactId: id });
  const links = session.ok
    ? await contactLinks(record, session.value)
    : { ids: [], message: ISSUE_TEXT[session.error], mfa: false };
  return { ...record, canEditCommercial: false, links };
}

/** The admin acting (an admin without the second factor goes to verify it), or a plain 404. */
export async function requireViewAs(agentId: string): Promise<string> {
  const admin = await requireAdmin();
  if (!isUuid(agentId)) notFound();
  return admin.id;
}

type Tables = Database['public']['Tables'];
export type ViewedConnection = Pick<
  Tables['whatsapp_connections']['Row'],
  'provider' | 'status' | 'status_reason' | 'display_phone'
>;

/** The agent's WhatsApp connection as stored; null when there is none or it could not be read. */
export async function viewedConnection(agentId: string): Promise<ViewedConnection | null> {
  const { data, error } = await createAdminClient()
    .from('whatsapp_connections')
    .select('provider, status, status_reason, display_phone')
    .eq('agent_id', agentId)
    .maybeSingle();
  if (error !== null) logger.error('admin_view_connection_failed', { error });
  return data;
}
