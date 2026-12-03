import 'server-only';

// The "Póliza" column of the clients table: for each client on the page, the newest current policy they
// hold as contratante and how many more. Two reads per page, whatever its size.
import type { SupabaseClient } from '@supabase/supabase-js';
import { logger } from '@/platform/logger';
import type { Database } from '@/types/database';
import { financeToday } from './finance';
import { rowPolicy, type RowPolicy } from './portfolio-types';

type Db = SupabaseClient<Database>;

export async function withPolicies<R extends { id: string }>(
  db: Db,
  agentId: string,
  rows: R[],
): Promise<(R & { policy: RowPolicy | null })[]> {
  if (rows.length === 0) return [];
  const links = await db
    .from('policy_people')
    .select('contact_id, policy_id')
    .eq('agent_id', agentId)
    .eq('role', 'contratante')
    .in(
      'contact_id',
      rows.map((r) => r.id),
    );
  const ids = [...new Set((links.data ?? []).map((l) => l.policy_id))];
  const policies =
    ids.length === 0
      ? { data: [], error: null }
      : await db
          .from('policies')
          .select(
            'id, insurer, cancelled, start_on, end_on, policy_number, payment_frequency, cancel_ot, cancel_date',
          )
          .eq('agent_id', agentId)
          .in('id', ids);
  const error = links.error ?? policies.error;
  if (error !== null) {
    logger.error('row_policies_failed', { error });
    throw new Error('No se pudieron cargar los clientes.');
  }
  const byId = new Map((policies.data ?? []).map((p) => [p.id, p]));
  const today = financeToday();
  return rows.map((r) => ({
    ...r,
    policy: rowPolicy(
      (links.data ?? []).flatMap((l) =>
        l.contact_id === r.id ? (byId.get(l.policy_id) ?? []) : [],
      ),
      today,
    ),
  }));
}
