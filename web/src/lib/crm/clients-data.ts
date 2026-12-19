import 'server-only';

// Reads for the clients list: one page of clients, the ids matching a filter and the insurer filter.
// The query* functions take the agent and a client; the agent's own page passes its signed-in client
// (RLS), the admin "ver como" passes the service client (lib/admin/view-as.ts).
import type { SupabaseClient } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/server';
import { logger } from '@/platform/logger';
import { requireCrmReader } from './agenda-session';
import type { Database } from '@/types/database';
import { hasOpps, searchPattern } from './list-query';
import { rowPolicy } from './portfolio-types';
import {
  classifyClient,
  compareClientUrgency,
  EMPTY_CARRIER_SNAPSHOT,
  mexicoToday,
  type CarrierPolicySnapshot,
} from './carrier-status';
import { loadCarrierPolicySnapshot } from './attention-queue-data';
import type { ListQuery } from './list-query';
import { queryPolicies } from './policies-data';
import { contractedLines } from './policy-lines';
import { clientAge } from './client-age';
import { loadDependentCounts, withDependents } from './client-dependents';
import type { ClientPage, ClientRow } from './client-types';
import { collectRanked, rankedClientIds } from './clients-ranked';
import { opportunityIds, queryOpportunities } from './opportunities-data';
import type { Opportunity } from './opportunities';

export const PAGE_SIZE = 50;
const STATE_SCAN_BATCH = 500;

type Supabase = Awaited<ReturnType<typeof createClient>>;

const ROW_COLUMNS = `id, name, wa_id, phone, client_type, insurers, birth_date, age, income_range,
  policy_people!policy_people_agent_id_contact_id_fkey(
    policies!policy_people_agent_id_policy_id_fkey(insurer, line, vehicle_id, cancelled, start_on, end_on, policy_number, previous_policy_number, renewal_policy_number, payment_frequency, cancel_ot, cancel_date)
  )`;
// Filter through a separate join so rows still show all of their contracted lines.
const ROW_COLUMNS_BY_LINE = `${ROW_COLUMNS},
  matching_line:policy_people!policy_people_agent_id_contact_id_fkey!inner(
    policies!policy_people_agent_id_policy_id_fkey!inner()
  )` as const;

type Db = SupabaseClient<Database>;

function clientsQuery(
  db: Db,
  agentId: string,
  {
    query,
    from,
    to,
    ids,
  }: {
    query: ListQuery;
    from: number;
    to: number;
    /** Only these clients (the ranked search results). */
    ids?: readonly string[];
  },
) {
  const contacts = db.from('contacts');
  let q = (query.line == null ? contacts.select(ROW_COLUMNS) : contacts.select(ROW_COLUMNS_BY_LINE))
    .eq('agent_id', agentId)
    // A relative César does not contact himself lives only in the family of the card.
    .eq('direct_contact', true)
    .eq('policy_people.role', 'contratante')
    // Most complete data first, then newest (owner, 2026-12-19). Search, opportunities and Estado
    // rank their own way; Etapa, Aseguradora and Ramo keep this order (the browser derives them).
    .order('completeness', { ascending: false })
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .range(from, to);
  if (query.type !== null) q = q.eq('client_type', query.type);
  if (query.insurer !== null) q = q.contains('insurers', [query.insurer]);
  if (query.line != null) {
    q = q.eq('matching_line.role', 'contratante');
    q =
      query.line === 'autos'
        ? q.or('line.eq.autos,and(line.is.null,vehicle_id.not.is.null)', {
            referencedTable: 'matching_line.policies',
          })
        : q.eq('matching_line.policies.line', query.line);
  }
  if (ids !== undefined) q = q.in('id', ids);
  return q;
}

type RawContactRow = NonNullable<Awaited<ReturnType<typeof clientsQuery>>['data']>[number];

interface ClassifiedRow {
  readonly row: ClientRow;
  readonly urgencyRank: number;
  readonly urgencyDays: number | null;
}

function classifyContactRow(
  raw: RawContactRow,
  snapshot: CarrierPolicySnapshot,
  today: string,
): ClassifiedRow {
  const { policy_people, birth_date, age, ...contact } = raw;
  const policies = policy_people.map(({ policies: p }) => p);
  const classification = classifyClient({ policies, snapshot, today });
  return {
    urgencyRank: classification.urgencyRank,
    urgencyDays: classification.urgencyDays,
    row: {
      ...contact,
      lines: contractedLines(policies),
      age: clientAge({ birth_date, age }, today),
      policy: rowPolicy(policies, today),
      portfolioState: classification.state,
      urgencyDays: classification.urgencyDays,
      urgencyReason: classification.urgencyReason,
    },
  };
}

async function fetchContactRange(
  db: Db,
  agentId: string,
  params: {
    readonly query: ListQuery;
    readonly from: number;
    readonly to: number;
    readonly ids?: readonly string[];
  },
): Promise<RawContactRow[]> {
  const { data, error } = await clientsQuery(db, agentId, params);
  if (error !== null) {
    logger.error('clients_list_failed', { code: error.code });
    throw new Error('No se pudieron cargar los clientes.');
  }
  return data;
}

/**
 * The clients matching the filters. With a search (`ranking`: ids, closest first) they come in that
 * order, reading ids a chunk at a time until `need` rows are found; without one, in the list's order.
 */
async function fetchContacts(
  db: Db,
  agentId: string,
  params: {
    readonly query: ListQuery;
    readonly ranking: readonly string[] | null;
    readonly need: number;
  },
): Promise<RawContactRow[]> {
  const { query, ranking, need } = params;
  if (ranking !== null) {
    return collectRanked(ranking, need, (ids) =>
      fetchContactRange(db, agentId, { query, from: 0, to: ids.length - 1, ids }),
    );
  }
  const rows: RawContactRow[] = [];
  for (let from = 0; rows.length < need; from += STATE_SCAN_BATCH) {
    const batch = await fetchContactRange(db, agentId, {
      query,
      from,
      to: from + STATE_SCAN_BATCH - 1,
    });
    rows.push(...batch);
    if (batch.length < STATE_SCAN_BATCH) break;
  }
  return rows;
}

async function portfolioMatches(db: Db, agentId: string, pattern: string): Promise<string[]> {
  const matches = await db.rpc('agent_portfolio_matches', {
    p_pattern: pattern,
    p_agent: agentId,
  });
  if (matches.error !== null)
    logger.error('portfolio_matches_failed', { code: matches.error.code });
  return matches.error === null ? matches.data : [];
}

/** Client ids for a search, closest first (fuzzy, owner 2026-12-14); null when nothing is searched. */
async function searchRanking(db: Db, agentId: string, q: string): Promise<string[] | null> {
  const pattern = searchPattern(q);
  if (pattern === null) return null;
  const exact = await portfolioMatches(db, agentId, pattern);
  return rankedClientIds(db, agentId, { q, exact });
}

/**
 * The list's ranked ids, or null for its normal order. A search ranks by closeness; opportunities
 * narrow it (and rank by need when nothing is searched).
 */
async function listRanking(
  db: Db,
  agentId: string,
  {
    query,
    snapshot,
    today,
  }: { query: ListQuery; snapshot: Promise<CarrierPolicySnapshot>; today: string },
): Promise<string[] | null> {
  const [search, opps] = await Promise.all([
    searchRanking(db, agentId, query.q),
    hasOpps(query)
      ? opportunityIds(db, agentId, { opps: query.opps ?? [], snapshot, today })
      : Promise.resolve(null),
  ]);
  if (opps === null || search === null) return search ?? opps;
  const keep = new Set(opps);
  return search.filter((id) => keep.has(id));
}

/**
 * One page of one agent's clients. When `query.estado` is set, evaluates all matching contacts
 * against their policies and latest carrier observations so state filtering and global urgency
 * sorting operate across the full portfolio (never truncated to 50 rows).
 */
export async function queryClients(
  db: Db,
  agentId: string,
  {
    query,
    offset,
    carrierSnapshot,
  }: {
    query: ListQuery;
    offset: number;
    /** May still be loading: the clients read does not wait for it. */
    carrierSnapshot?: CarrierPolicySnapshot | Promise<CarrierPolicySnapshot> | undefined;
  },
): Promise<ClientPage> {
  const snapshotLoad = Promise.resolve(carrierSnapshot ?? EMPTY_CARRIER_SNAPSHOT);
  // Awaited on every path below; this only keeps an early failure from going unhandled.
  snapshotLoad.catch(() => undefined);
  const today = mexicoToday();
  if (query.view === 'polizas') {
    const [policies, opps] = await Promise.all([
      queryPolicies(db, agentId, { query, snapshot: snapshotLoad, today }),
      hasOpps(query)
        ? opportunityIds(db, agentId, { opps: query.opps ?? [], snapshot: snapshotLoad, today })
        : Promise.resolve(null),
    ]);
    if (opps === null) return { rows: [], more: false, policies };
    const keep = new Set(opps);
    return { rows: [], more: false, policies: policies.filter((p) => keep.has(p.contactId)) };
  }
  const dependentsLoad = loadDependentCounts(db, agentId);
  const ranking = await listRanking(db, agentId, { query, snapshot: snapshotLoad, today });
  const targetEstado = query.estado ?? null;

  if (targetEstado !== null) {
    const [all, snapshot] = await Promise.all([
      fetchContacts(db, agentId, { query, ranking, need: Infinity }),
      snapshotLoad,
    ]);
    const matched = all
      .map((raw) => classifyContactRow(raw, snapshot, today))
      .filter((entry) => entry.row.portfolioState === targetEstado);
    // With a search the closest match stays first; otherwise the most urgent.
    if (targetEstado === 'por_renovar' && ranking === null) {
      matched.sort((a, b) =>
        compareClientUrgency(
          { urgencyRank: a.urgencyRank, urgencyDays: a.urgencyDays, name: a.row.name },
          { urgencyRank: b.urgencyRank, urgencyDays: b.urgencyDays, name: b.row.name },
        ),
      );
    }
    const slice = matched.slice(offset, offset + PAGE_SIZE);
    return {
      rows: withDependents(
        slice.map((entry) => entry.row),
        await dependentsLoad,
      ),
      more: matched.length > offset + PAGE_SIZE,
    };
  }

  // One extra row tells whether another page exists, without counting the table.
  const [data, snapshot, dependents] = await Promise.all([
    ranking === null
      ? fetchContactRange(db, agentId, { query, from: offset, to: offset + PAGE_SIZE })
      : fetchContacts(db, agentId, { query, ranking, need: offset + PAGE_SIZE + 1 }).then((rows) =>
          rows.slice(offset),
        ),
    snapshotLoad,
    dependentsLoad,
  ]);
  const rows = data.slice(0, PAGE_SIZE).map((raw) => classifyContactRow(raw, snapshot, today).row);
  return { rows: withDependents(rows, dependents), more: data.length > PAGE_SIZE };
}

/** Applies the same contact filters as Todos to the full set of eligible queue contacts. */
export async function queryMatchingClientIds(
  db: Db,
  agentId: string,
  query: ListQuery,
): Promise<string[]> {
  const state = query.estado ?? null;
  const snapshotLoad =
    state === null && !hasOpps(query)
      ? Promise.resolve(EMPTY_CARRIER_SNAPSHOT)
      : loadCarrierPolicySnapshot(agentId);
  const today = mexicoToday();
  const ranking = await listRanking(db, agentId, { query, snapshot: snapshotLoad, today });
  const [rows, snapshot] = await Promise.all([
    fetchContacts(db, agentId, { query, ranking, need: Infinity }),
    snapshotLoad,
  ]);
  return rows.flatMap((row) =>
    state === null || classifyContactRow(row, snapshot, today).row.portfolioState === state
      ? [row.id]
      : [],
  );
}

/**
 * The insurers among one agent's clients, for the filter menu. On a failed read the menu just leaves the
 * insurer section out: the list itself still works.
 */
export async function queryInsurers(db: Db, agentId: string): Promise<string[]> {
  const { data, error } = await db.rpc('agent_insurers', { p_agent: agentId });
  if (error !== null) {
    logger.error('insurers_list_failed', { code: error.code });
    return [];
  }
  return data;
}

/** One page of the signed-in agent's clients. */
export async function listClients(
  query: ListQuery,
  offset: number,
  supabase?: Supabase,
): Promise<ClientPage> {
  const reader = await requireCrmReader();
  const carrierSnapshot = loadCarrierPolicySnapshot(reader.agentId);
  const db = supabase ?? (await createClient());
  return queryClients(db, reader.agentId, { query, offset, carrierSnapshot });
}

/** The insurers among the signed-in agent's clients. */
export async function listInsurers(supabase?: Supabase): Promise<string[]> {
  const reader = await requireCrmReader();
  return queryInsurers(supabase ?? (await createClient()), reader.agentId);
}

/** The opportunities among the signed-in agent's clients. */
export async function listOpportunities(supabase?: Supabase): Promise<Opportunity[]> {
  const reader = await requireCrmReader();
  return queryOpportunities(supabase ?? (await createClient()), reader.agentId);
}
