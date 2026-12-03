import 'server-only';

// "Ver como": an allowed admin, signed in with MFA on their own account, sees another agent's clients
// list and panels exactly as the agent does, read with the service client. Never the agent's password or
// session. Every view is logged; edits of people, cars and policies go through portfolio-actions.ts,
// which record the admin as their author.
import {
  queryClientRecord,
  queryClients,
  queryInsurers,
  type ClientDetail,
  type ClientPage,
} from '@/lib/crm/clients-data';
import type { ListQuery } from '@/lib/crm/list-query';
import { createAdminClient } from '@/lib/supabase/admin';
import { logger } from '@/platform/logger';
import { isUuid } from './admins';

export async function viewedAgent(
  adminId: string,
  agentId: string,
): Promise<{ name: string } | null> {
  if (!isUuid(agentId)) return null;
  const { data, error } = await createAdminClient()
    .from('agents')
    .select('name')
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
export function viewedClients(
  agentId: string,
  query: ListQuery,
  offset: number,
): Promise<ClientPage> {
  return queryClients(createAdminClient(), agentId, { query, offset });
}

export function viewedInsurers(agentId: string): Promise<string[]> {
  return queryInsurers(createAdminClient(), agentId);
}

/** The agent's client panel. Case links and commercial edits stay with the agent. */
export async function viewedClient(
  adminId: string,
  agentId: string,
  id: string,
): Promise<ClientDetail | null> {
  if (!isUuid(id)) return null;
  const record = await queryClientRecord(createAdminClient(), agentId, id);
  if (record === null) return null;
  logger.info('admin_view_client', { adminId, agentId, contactId: id });
  return { ...record, canEditCommercial: false, links: { ids: [], message: null, mfa: false } };
}
