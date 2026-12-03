import 'server-only';

// "Ver como": an allowed admin, signed in with MFA on their own account, sees another agent's clients
// list and panels exactly as the agent does, read with the service client. Never the agent's password or
// session. Every view is logged; edits of people, cars and policies go through portfolio-actions.ts,
// which record the admin as their author.
import {
  botStages,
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
  const stages = await botStages(await viewAsPortalSession(agentId));
  return queryClients(createAdminClient(), agentId, { query, offset, stages });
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

/** The agent's "Datos para GNP". A failed read throws: defaults would overwrite the stored values. */
export async function viewedGnpSettings(
  agentId: string,
): Promise<Tables['agent_gnp_settings']['Row'] | null> {
  const { data, error } = await createAdminClient()
    .from('agent_gnp_settings')
    .select('*')
    .eq('agent_id', agentId)
    .maybeSingle();
  if (error !== null) {
    logger.error('admin_view_gnp_settings_failed', { error });
    throw new Error('No se pudieron cargar los datos para GNP.');
  }
  return data;
}
