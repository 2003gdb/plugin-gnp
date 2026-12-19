// Reads for the Pólizas tab: every policy of one agent with its contratante, in batches (PostgREST
// returns at most 1000 rows per request). One agent has a few thousand policies at most, so the tab
// loads them all at once and the browser filters them without asking the server again.
import type { SupabaseClient } from '@supabase/supabase-js';
import { logger } from '@/platform/logger';
import type { Database } from '@/types/database';
import type { CarrierPolicySnapshot } from './carrier-status';
import type { ListQuery } from './list-query';
import {
  buildPolicyRows,
  filterPolicyRows,
  type PolicyListRow,
  type RawPolicy,
} from './policies-list';

const BATCH = 1000;
const MAX_POLICIES = 20_000;

const COLUMNS = `id, insurer, line, policy_number, previous_policy_number, renewal_policy_number, end_on,
  cancelled, cancel_ot, cancel_date,
  policy_people!policy_people_agent_id_policy_id_fkey(
    contacts!policy_people_agent_id_contact_id_fkey(id, name, phone, wa_id, client_type, search_text)
  )`;

async function fetchAllPolicies(
  db: SupabaseClient<Database>,
  agentId: string,
): Promise<RawPolicy[]> {
  const all: RawPolicy[] = [];
  for (let from = 0; from < MAX_POLICIES; from += BATCH) {
    const { data, error } = await db
      .from('policies')
      .select(COLUMNS)
      .eq('agent_id', agentId)
      .eq('policy_people.role', 'contratante')
      .order('id')
      .range(from, from + BATCH - 1);
    if (error !== null) {
      logger.error('policies_list_failed', { code: error.code });
      throw new Error('No se pudieron cargar las pólizas.');
    }
    all.push(...data);
    if (data.length < BATCH) break;
  }
  return all;
}

/** The Pólizas tab for one agent, already searched and filtered. */
export async function queryPolicies(
  db: SupabaseClient<Database>,
  agentId: string,
  {
    query,
    snapshot: snapshotLoad,
    today,
  }: {
    query: ListQuery;
    /** May still be loading: the policies read does not wait for it. */
    snapshot: CarrierPolicySnapshot | Promise<CarrierPolicySnapshot>;
    today: string;
  },
): Promise<PolicyListRow[]> {
  const [raw, snapshot] = await Promise.all([fetchAllPolicies(db, agentId), snapshotLoad]);
  return filterPolicyRows(buildPolicyRows(raw, { snapshot, today, q: query.q }), query);
}
