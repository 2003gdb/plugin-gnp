import 'server-only';

// "Ver como": an allowed admin, signed in with MFA on their own account, sees another agent's clients
// list and panels exactly as the agent does, read with the service client. Never the agent's password or
// session. Every view is logged. Owner edits record the owner as their author.
import { cache } from 'react';
import type { AttentionQueue } from '@/lib/crm/attention-queue';
import type { AttentionInputs } from '@/lib/crm/attention-queue-data';
import {
  loadAttentionQueue,
  loadCarrierPolicySnapshot,
  toBotCaseRows,
} from '@/lib/crm/attention-queue-data';
import { queryClientRecord } from '@/lib/crm/client-detail-data';
import { contactLinks } from '@/lib/crm/client-links';
import { EMPTY_CONTACT_LINKS, type ClientDetail, type ClientPage } from '@/lib/crm/client-types';
import { queryClients, queryInsurers } from '@/lib/crm/clients-data';
import { queryOpportunities } from '@/lib/crm/opportunities-data';
import type { Opportunity } from '@/lib/crm/opportunities';
import { EMPTY_ATTENTION, loadAttention, type Attention } from '@/lib/crm/attention';
import type { AttentionFilter, ListQuery } from '@/lib/crm/list-query';
import { createAdminClient } from '@/lib/supabase/admin';
import { logger } from '@/platform/logger';
import type { Agent } from '@/types';
import { notFound } from 'next/navigation';
import { AgendaAccessError } from '@/lib/crm/agenda-session';
import { readCrmConnection } from '@/lib/whatsapp/crm-connection';
import { hasConfiguredWhatsapp } from '@/lib/whatsapp/crm-status';
import { isUuid, requireAdmin } from './admins';
import { viewAsPortalSession } from './view-as-portal';

export const viewedAgent = cache(async function viewedAgent(
  adminId: string,
  agentId: string,
): Promise<Pick<Agent, 'name' | 'email' | 'whatsapp_message_templates' | 'whatsapp_templates_revision'> | null> {
  if (!isUuid(agentId)) return null;
  const { data, error } = await createAdminClient()
    .from('agents')
    .select('name, email, whatsapp_message_templates, whatsapp_templates_revision')
    .eq('id', agentId)
    .maybeSingle();
  if (error !== null) {
    logger.error('admin_view_agent_failed', { error });
    throw new Error('No se pudo cargar el agente.');
  }
  if (data !== null) logger.info('admin_view_as', { adminId, agentId });
  return data;
});

/** One page of the agent's clients, with the same filters and search as the agent's own list. */
export async function viewedClients(
  agentId: string,
  query: ListQuery,
  offset: number,
): Promise<ClientPage> {
  const carrierSnapshot = loadCarrierPolicySnapshot(agentId);
  return queryClients(createAdminClient(), agentId, { query, offset, carrierSnapshot });
}

export function viewedInsurers(agentId: string): Promise<string[]> {
  return queryInsurers(createAdminClient(), agentId);
}

/** The sales opportunities among the viewed agent's clients, for the filter menu. */
export function viewedOpportunities(agentId: string): Promise<Opportunity[]> {
  return queryOpportunities(createAdminClient(), agentId);
}

/** The agent's conversational "Por atender" rows, or an empty queue when they use only CRM. */
export async function viewedAttention(
  agentId: string,
  filter: AttentionFilter | null,
): Promise<Attention> {
  const session = await viewAsPortalSession(agentId);
  if (!session.ok) throw new AgendaAccessError(session.error);
  if (!hasConfiguredWhatsapp(await viewedConnection(agentId))) return EMPTY_ATTENTION;
  return loadAttention({
    db: createAdminClient(),
    agentId,
    session,
    filter,
  });
}

/** The agent's Momento 2 attention queue in admin "ver como" (read-only). */
export async function viewedAttentionQueue(
  agentId: string,
  attention: Attention,
  inputs?: Promise<AttentionInputs>,
): Promise<AttentionQueue> {
  const botCases = toBotCaseRows(attention);
  const hasBotEngine = hasConfiguredWhatsapp(await viewedConnection(agentId));
  return loadAttentionQueue(agentId, { hasBotEngine, botCases, inputs });
}

/** The agent's client panel, with the agent's linked cases (read only). Commercial edits stay with the agent. */
export async function viewedClient(
  adminId: string,
  agentId: string,
  id: string,
): Promise<ClientDetail | null> {
  if (!isUuid(id)) return null;
  const session = await viewAsPortalSession(agentId);
  if (!session.ok) return null;
  const record = await queryClientRecord(createAdminClient(), agentId, id);
  if (record === null) return null;
  logger.info('admin_view_client', { adminId, agentId, contactId: id });
  const links = hasConfiguredWhatsapp(await viewedConnection(agentId))
    ? await contactLinks(record, session.value)
    : EMPTY_CONTACT_LINKS;
  return { ...record, canEditCommercial: false, links };
}

/** The admin acting (an admin without the second factor goes to verify it), or a plain 404. */
export async function requireViewAs(agentId: string): Promise<string> {
  const admin = await requireAdmin();
  if (!isUuid(agentId)) notFound();
  return admin.id;
}

/** The authorized target's stored connection. Callers verify impersonation before reading it. */
export const viewedConnection = cache((agentId: string) =>
  readCrmConnection(createAdminClient(), agentId),
);
