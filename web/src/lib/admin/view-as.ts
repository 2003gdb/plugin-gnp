import 'server-only';

// Read-only "ver como": an allowed admin, signed in with MFA on their own account, sees another agent's
// clients exactly as stored. Never the agent's password or session; reads only; every view is logged.
import { formatMessageTime } from '@/components/crm/format';
import type { ClientDetail, ClientRow } from '@/lib/crm/clients-data';
import { searchPattern } from '@/lib/crm/list-query';
import { createAdminClient } from '@/lib/supabase/admin';
import { logger } from '@/platform/logger';
import { loadPortfolio } from '@/lib/crm/portfolio-data';
import { isUuid } from './admins';

const PAGE = 100;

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

export async function viewedClients(agentId: string, q: string): Promise<ClientRow[]> {
  let query = createAdminClient()
    .from('contacts')
    .select('id, name, wa_id, stage, client_type, lines, last_contact_at')
    .eq('agent_id', agentId)
    .order('name')
    .limit(PAGE);
  const pattern = searchPattern(q);
  if (pattern !== null) query = query.ilike('search_text', pattern);
  const { data, error } = await query;
  if (error !== null) {
    logger.error('admin_view_clients_failed', { error });
    throw new Error('No se pudieron cargar los clientes.');
  }
  return data;
}

export async function viewedClient(agentId: string, id: string): Promise<ClientDetail | null> {
  if (!isUuid(id)) return null;
  const { data, error } = await createAdminClient()
    .from('contacts')
    .select(
      'id, updated_at, name, wa_id, stage, data, bot_paused, client_type, lines, next_contact_on, policy_number, policy_start_on, coverage, rfc, vin, plates, last_contact_at',
    )
    .eq('id', id)
    .eq('agent_id', agentId)
    .maybeSingle();
  if (error !== null) {
    logger.error('admin_view_client_failed', { error });
    throw new Error('No se pudo cargar este cliente.');
  }
  if (data === null) return null;
  const { last_contact_at: lastAt, ...contact } = data;
  return {
    ...contact,
    messages: [],
    lastContact: lastAt !== null ? formatMessageTime(lastAt) : null,
    links: { ids: [], message: null, mfa: false },
    canEditCommercial: false,
    portfolio: await loadPortfolio(createAdminClient(), agentId, id),
  };
}
