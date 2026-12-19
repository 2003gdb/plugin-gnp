import 'server-only';

// Reads one agent's clients, their families, policies and cars, and finds each client's sales
// opportunities (opportunities.ts). One light scan of the agent's portfolio, like the Pólizas tab.
import type { SupabaseClient } from '@supabase/supabase-js';
import { logger } from '@/platform/logger';
import type { Database } from '@/types/database';
import { loadCarrierPolicySnapshot } from './attention-queue-data';
import { mexicoToday, snapshotFor, type CarrierPolicySnapshot } from './carrier-status';
import { clientAge } from './client-age';
import {
  availableOpportunities,
  clientOpportunities,
  rankOpportunities,
  type IndexedClient,
  type Opportunity,
  type OpportunityPolicy,
  type OpportunityRelative,
} from './opportunities';

/** PostgREST returns at most this many rows per request. */
const SCAN_BATCH = 1000;

const POLICY = `insurer, policy_number, line, vehicle_id, cancelled, cancel_date, end_on,
  renewal_policy_number`;
const COLUMNS = `id, direct_contact, group_main_id, relationship, economic_dependent, birth_date, age,
  marital_status, medical_service, income_range,
  policy_people!policy_people_agent_id_contact_id_fkey(
    role, policies!policy_people_agent_id_policy_id_fkey(${POLICY})
  ),
  vehicles!vehicles_agent_id_contact_id_fkey(policies!policies_agent_id_vehicle_id_fkey(${POLICY}))`;

type Db = SupabaseClient<Database>;
type SnapshotLoad = CarrierPolicySnapshot | Promise<CarrierPolicySnapshot>;

function scanPage(db: Db, agentId: string, from: number) {
  return (
    db
      .from('contacts')
      .select(COLUMNS)
      .eq('agent_id', agentId)
      // The clients list's own order, so ties keep it.
      .order('completeness', { ascending: false })
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .range(from, from + SCAN_BATCH - 1)
  );
}

type Row = NonNullable<Awaited<ReturnType<typeof scanPage>>['data']>[number];
type RawPolicy = Row['policy_people'][number]['policies'];

async function scanContacts(db: Db, agentId: string): Promise<Row[]> {
  const all: Row[] = [];
  for (let from = 0; ; from += SCAN_BATCH) {
    const { data, error } = await scanPage(db, agentId, from);
    if (error !== null) {
      logger.error('opportunities_scan_failed', { code: error.code });
      throw new Error('No se pudieron cargar las oportunidades.');
    }
    all.push(...data);
    if (data.length < SCAN_BATCH) return all;
  }
}

/** Every client of the agent (list order) with their opportunities. */
export async function loadOpportunityIndex(
  db: Db,
  agentId: string,
  { snapshot: snapshotLoad, today }: { snapshot: SnapshotLoad; today: string },
): Promise<IndexedClient[]> {
  // The scan does not need the carrier reports, so both load together.
  const [rows, snapshot] = await Promise.all([scanContacts(db, agentId), snapshotLoad]);
  const toPolicy = (p: RawPolicy): OpportunityPolicy => ({
    ...p,
    carrierCancelled: snapshotFor(snapshot, p.insurer, p.policy_number).cancellation !== undefined,
  });
  const covered = (row: Row): OpportunityPolicy[] =>
    row.policy_people.map(({ policies }) => toPolicy(policies));

  const families = new Map<string, OpportunityRelative[]>();
  for (const row of rows) {
    if (row.group_main_id === null || row.group_main_id === row.id) continue;
    const family = families.get(row.group_main_id) ?? [];
    family.push({
      relationship: row.relationship,
      economic_dependent: row.economic_dependent,
      covered: covered(row),
    });
    families.set(row.group_main_id, family);
  }

  return rows
    .filter((row) => row.direct_contact)
    .map((row) => ({
      id: row.id,
      ...clientOpportunities(
        {
          age: clientAge(row, today),
          marital_status: row.marital_status,
          medical_service: row.medical_service,
          income_range: row.income_range,
          covered: covered(row),
          contracted: row.policy_people.flatMap(({ role, policies }) =>
            role === 'contratante' ? [toPolicy(policies)] : [],
          ),
          vehicles: row.vehicles.map((v) => ({ policies: v.policies.map(toPolicy) })),
        },
        families.get(row.id) ?? [],
        today,
      ),
    }));
}

/** The clients with every picked opportunity, the neediest first (owner, 2026-12-19). */
export async function opportunityIds(
  db: Db,
  agentId: string,
  {
    opps,
    snapshot,
    today,
  }: { opps: readonly Opportunity[]; snapshot: SnapshotLoad; today: string },
): Promise<string[]> {
  return rankOpportunities(await loadOpportunityIndex(db, agentId, { snapshot, today }), opps);
}

/**
 * The opportunities at least one of the agent's clients has, for the filter menu (the rest stay
 * hidden). On a failed read the menu just leaves the section out: the list itself still works.
 */
export async function queryOpportunities(db: Db, agentId: string): Promise<Opportunity[]> {
  try {
    const snapshot = loadCarrierPolicySnapshot(agentId);
    const index = await loadOpportunityIndex(db, agentId, { snapshot, today: mexicoToday() });
    return availableOpportunities(index);
  } catch (error) {
    logger.error('opportunities_menu_failed', { error: String(error) });
    return [];
  }
}
