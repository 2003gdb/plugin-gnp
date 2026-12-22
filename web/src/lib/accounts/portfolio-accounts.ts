import 'server-only';

// Accounts that work in a portfolio: the agent who owns it first, then the ones the owner added.
import type { SupabaseClient } from '@supabase/supabase-js';
import { logger } from '@/platform/logger';
import type { Agent, PortfolioAccount } from '@/types';
import type { Database } from '@/types/database';

/** `db` is the signed-in client (RLS) for the agent's own page, the admin client for "ver como". */
export async function loadPortfolioAccounts(
  db: SupabaseClient<Database>,
  agent: Pick<Agent, 'id' | 'name' | 'email'>,
): Promise<PortfolioAccount[]> {
  const owner: PortfolioAccount = { id: agent.id, name: agent.name, email: agent.email, admin: true };
  const { data, error } = await db
    .from('portfolio_members')
    .select('user_id, name, email')
    .eq('agent_id', agent.id)
    .order('created_at');
  if (error !== null) {
    logger.error('portfolio_accounts_read_failed', { code: error.code });
    throw new Error('No se pudieron cargar las cuentas.');
  }
  return [
    owner,
    ...data.map((member) => ({
      id: member.user_id,
      name: member.name,
      email: member.email,
      admin: false,
    })),
  ];
}
