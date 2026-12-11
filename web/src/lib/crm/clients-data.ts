import 'server-only';

// Reads for the clients page: one page of the list, the insurer filter and the full detail of one
// client. The query* functions take the agent and a client; the agent's own page passes its signed-in
// client (RLS), the admin "ver como" passes the service client (lib/admin/view-as.ts).
import type { SupabaseClient } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/server';
import { logger } from '@/platform/logger';
import { listCases } from '@/lib/engine-portal/case-file';
import { readLegacyLinks } from '@/lib/engine-portal/legacy-links';
import { phoneKey } from './attention-reasons';
import { ISSUE_TEXT } from '@/lib/engine-portal/result';
import { requireCrmReader } from './agenda-session';
import type { PortalSession } from '@/lib/engine-portal/server';
import type { Contact } from '@/types';
import type { Database } from '@/types/database';
import { searchPattern } from './list-query';
import { loadPortfolio } from './portfolio-data';
import type { Portfolio, RowPolicy } from './portfolio-types';
import { rowPolicy } from './portfolio-types';
import {
  classifyClient,
  classifyPolicy,
  compareClientUrgency,
  EMPTY_CARRIER_SNAPSHOT,
  mexicoToday,
  type CarrierPolicySnapshot,
  type PortfolioState,
} from './carrier-status';
import { loadCarrierPolicySnapshot, loadCarrierSnapshotForPolicies } from './attention-queue-data';
import type { ListQuery } from './list-query';
import { queryPolicies } from './policies-data';
import { contractedLines, contractedPolicies } from './policy-lines';
import { clientAge } from './client-age';
import { withDependents } from './client-dependents';
import type { PolicyListRow } from './policies-list';
import { compatibleContactSearch, type ContactSearchColumn } from './contact-search';

export const PAGE_SIZE = 50;
const STATE_SCAN_BATCH = 500;

type Supabase = Awaited<ReturnType<typeof createClient>>;

export type ClientRow = Pick<Contact, 'id' | 'name' | 'wa_id' | 'client_type'> & {
  phone?: string | null | undefined;
  insurers: string[];
  /** Lines of the policies where this person is the contratante. */
  lines?: string[] | undefined;
  /** From the birth date, else the age written in Perfil. */
  age?: number | null | undefined;
  /** Income range from Perfil (`10_20`, `20_40`, `mas_40`). */
  income_range?: string | null | undefined;
  /** Relatives in Familia marked "¿Depende económicamente?". */
  dependents?: number | undefined;
  /** The newest current policy, for the "Póliza" column; null when there is none. */
  policy: RowPolicy | null;
  /** Honest 4-state portfolio classification across all policies + latest carrier observations. */
  portfolioState?: PortfolioState | undefined;
  /** Days until the driving policy event (negative = overdue/past due), or null. */
  urgencyDays?: number | null | undefined;
  /** Short Spanish reason for urgent/attention/cancelled rows, or null. */
  urgencyReason?: string | null | undefined;
};

export type ClientDetail = Pick<
  Contact,
  'id' | 'updated_at' | 'name' | 'wa_id' | 'client_type' | 'lines'
> & {
  phone?: string | null | undefined;
  links: ContactLinks;
  canEditCommercial: boolean;
  portfolio: Portfolio | null;
};

export interface ContactLinks {
  readonly ids: string[];
  readonly message: string | null;
  readonly mfa: boolean;
}

export const EMPTY_CONTACT_LINKS: ContactLinks = { ids: [], message: null, mfa: false };

/**
 * The engine cases of this client, read with the given engine session: the ones linked by hand and the
 * visual candidates with the exact full international phone. An explicit link always wins; no
 * canonical association or identity is created by this read.
 */
export async function contactLinks(
  contact: { id: string; wa_id: string | null },
  session: PortalSession,
): Promise<ContactLinks> {
  const [linked, cases] = await Promise.all([
    readLegacyLinks(session.client, session.tenantId),
    listCases(session.client, session.tenantId),
  ]);
  const key = phoneKey(contact.wa_id);
  const linkedCases = new Set(linked.ok ? linked.value.map((row) => row.conversation_id) : []);
  const byPhone =
    linked.ok && cases.ok && key !== null
      ? cases.value
          .filter(
            (row) =>
              !linkedCases.has(row.conversation_id) && phoneKey(row.customer_whatsapp) === key,
          )
          .map((row) => row.conversation_id)
      : [];
  const byHand = linked.ok
    ? linked.value
        .filter((row) => row.legacy_contact_id === contact.id)
        .map((row) => row.conversation_id)
    : [];
  const issue = !linked.ok ? linked.error : !cases.ok ? cases.error : undefined;
  return {
    ids: [...new Set([...byHand, ...byPhone])],
    message: issue === undefined ? null : ISSUE_TEXT[issue],
    mfa: issue === 'mfa',
  };
}

const ROW_COLUMNS = `id, name, wa_id, phone, client_type, insurers, birth_date, age, income_range,
  policy_people!policy_people_agent_id_contact_id_fkey(
    policies!policy_people_agent_id_policy_id_fkey(insurer, line, vehicle_id, cancelled, start_on, end_on, policy_number, previous_policy_number, renewal_policy_number, payment_frequency, cancel_ot, cancel_date)
  )`;
// Filter through a separate join so rows still show all of their contracted lines.
const ROW_COLUMNS_BY_LINE = `${ROW_COLUMNS},
  matching_line:policy_people!policy_people_agent_id_contact_id_fkey!inner(
    policies!policy_people_agent_id_policy_id_fkey!inner()
  )` as const;
const DETAIL_COLUMNS = 'id, updated_at, name, wa_id, phone, client_type';

type Db = SupabaseClient<Database>;
export interface ClientPage {
  rows: ClientRow[];
  more: boolean;
  /** Set on the Pólizas tab instead of `rows`: every matching policy, one row each. */
  policies?: PolicyListRow[] | undefined;
}
/** The panel's data that does not depend on who is looking (no case links, no edit rights). */
export type ClientRecord = Omit<ClientDetail, 'links' | 'canEditCommercial'>;

function clientsQuery(
  db: Db,
  agentId: string,
  {
    query,
    from,
    to,
    search,
  }: {
    query: ListQuery;
    from: number;
    to: number;
    search?: { pattern: string; matches: string[]; column: ContactSearchColumn };
  },
) {
  const contacts = db.from('contacts');
  let q = (query.line == null ? contacts.select(ROW_COLUMNS) : contacts.select(ROW_COLUMNS_BY_LINE))
    .eq('agent_id', agentId)
    // A relative César does not contact himself lives only in the family of the card.
    .eq('direct_contact', true)
    .eq('policy_people.role', 'contratante')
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
  if (search !== undefined) {
    const { column, pattern, matches } = search;
    q =
      matches.length === 0
        ? q.ilike(column, pattern)
        : q.or(`${column}.ilike.${pattern},id.in.(${matches.join(',')})`);
  }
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
    readonly pattern: string | null;
    readonly matches: string[];
  },
): Promise<RawContactRow[]> {
  const { query, from, to, pattern, matches } = params;
  const { data, error } =
    pattern === null
      ? await clientsQuery(db, agentId, { query, from, to })
      : await compatibleContactSearch((column) =>
          clientsQuery(db, agentId, { query, from, to, search: { column, pattern, matches } }),
        );
  if (error !== null) {
    logger.error('clients_list_failed', { code: error.code });
    throw new Error('No se pudieron cargar los clientes.');
  }
  return data;
}

async function fetchAllMatchingContacts(
  db: Db,
  agentId: string,
  params: {
    readonly query: ListQuery;
    readonly pattern: string | null;
    readonly matches: string[];
  },
): Promise<RawContactRow[]> {
  const rows: RawContactRow[] = [];
  for (let from = 0; ; from += STATE_SCAN_BATCH) {
    const batch = await fetchContactRange(db, agentId, {
      ...params,
      from,
      to: from + STATE_SCAN_BATCH - 1,
    });
    rows.push(...batch);
    if (batch.length < STATE_SCAN_BATCH) return rows;
  }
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
    carrierSnapshot?: CarrierPolicySnapshot | undefined;
  },
): Promise<ClientPage> {
  const snapshot = carrierSnapshot ?? EMPTY_CARRIER_SNAPSHOT;
  const today = mexicoToday();
  if (query.view === 'polizas') {
    const policies = await queryPolicies(db, agentId, { query, snapshot, today });
    return { rows: [], more: false, policies };
  }
  const pattern = searchPattern(query.q);
  const matches = pattern === null ? [] : await portfolioMatches(db, agentId, pattern);
  const targetEstado = query.estado ?? null;

  if (targetEstado !== null) {
    const all = await fetchAllMatchingContacts(db, agentId, { query, pattern, matches });
    const matched = all
      .map((raw) => classifyContactRow(raw, snapshot, today))
      .filter((entry) => entry.row.portfolioState === targetEstado);
    if (targetEstado === 'por_renovar') {
      matched.sort((a, b) =>
        compareClientUrgency(
          { urgencyRank: a.urgencyRank, urgencyDays: a.urgencyDays, name: a.row.name },
          { urgencyRank: b.urgencyRank, urgencyDays: b.urgencyDays, name: b.row.name },
        ),
      );
    }
    const slice = matched.slice(offset, offset + PAGE_SIZE);
    return {
      rows: await withDependents(
        db,
        agentId,
        slice.map((entry) => entry.row),
      ),
      more: matched.length > offset + PAGE_SIZE,
    };
  }

  // One extra row tells whether another page exists, without counting the table.
  const data = await fetchContactRange(db, agentId, {
    query,
    from: offset,
    to: offset + PAGE_SIZE,
    pattern,
    matches,
  });
  const rows = data.slice(0, PAGE_SIZE).map((raw) => classifyContactRow(raw, snapshot, today).row);
  return { rows: await withDependents(db, agentId, rows), more: data.length > PAGE_SIZE };
}

/** Applies the same contact filters as Todos to the full set of eligible queue contacts. */
export async function queryMatchingClientIds(
  db: Db,
  agentId: string,
  query: ListQuery,
): Promise<string[]> {
  const pattern = searchPattern(query.q);
  const matches = pattern === null ? [] : await portfolioMatches(db, agentId, pattern);
  const rows = await fetchAllMatchingContacts(db, agentId, { query, pattern, matches });
  const state = query.estado ?? null;
  const snapshot =
    state === null ? EMPTY_CARRIER_SNAPSHOT : await loadCarrierPolicySnapshot(agentId);
  const today = mexicoToday();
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

async function loadRenewedNumbers(
  db: Db,
  agentId: string,
  policyNumbers: readonly string[],
): Promise<string[]> {
  if (policyNumbers.length === 0) return [];
  const { data } = await db
    .from('policies')
    .select('previous_policy_number')
    .eq('agent_id', agentId)
    .in('previous_policy_number', [...policyNumbers]);
  return (data ?? [])
    .map((row) => row.previous_policy_number)
    .filter((num): num is string => num !== null);
}

async function enrichPortfolioCarrierState(
  db: Db,
  agentId: string,
  portfolio: Portfolio,
): Promise<Portfolio> {
  if (portfolio.policies.length === 0) return portfolio;
  const policyNumbers = [
    ...new Set(
      portfolio.policies
        .map((p) => p.policy_number)
        .filter((n): n is string => n !== null && n !== ''),
    ),
  ];
  const [snapshot, renewedFromDb] = await Promise.all([
    loadCarrierSnapshotForPolicies(agentId, policyNumbers),
    loadRenewedNumbers(db, agentId, policyNumbers),
  ]);
  const renewedNumbers = new Set<string>(renewedFromDb);
  for (const p of portfolio.policies) {
    if (p.previous_policy_number !== null) renewedNumbers.add(p.previous_policy_number);
  }
  const today = mexicoToday();
  const policies = portfolio.policies.map((p) => {
    const number = p.policy_number;
    const rawReceipts = number !== null ? (snapshot.receiptsByPolicy.get(number) ?? []) : [];
    const c = classifyPolicy({
      policy: p,
      receipts: rawReceipts,
      renewal: number !== null ? snapshot.renewalByPolicy.get(number) : undefined,
      today,
      renewedPolicyNumbers: renewedNumbers,
    });
    const carrier_receipts = rawReceipts
      .filter((r) => !r.is_additional_contribution)
      .map((r) => ({
        externalFolio: r.external_folio,
        reportKind: r.report_kind,
        carrierStatus: r.carrier_status,
        amountCentavos: r.amount_centavos ?? null,
        currency: r.currency ?? 'MXN',
        periodStart: r.period_start,
        periodEnd: r.period_end,
        paidOn: r.paid_on ?? null,
        cancelledOn: r.cancelled_on ?? null,
        channel: r.channel,
      }));
    return {
      ...p,
      carrier_state: { state: c.state, urgencyDays: c.daysUntil, urgencyReason: c.reason },
      carrier_receipts,
    };
  });
  return { ...portfolio, policies };
}

/** What the client panel shows of one client, or null when the client is not this agent's. */
export async function queryClientRecord(
  db: Db,
  agentId: string,
  id: string,
): Promise<ClientRecord | null> {
  const { data, error } = await db
    .from('contacts')
    .select(DETAIL_COLUMNS)
    .eq('id', id)
    .eq('agent_id', agentId)
    .maybeSingle();
  if (error !== null) {
    logger.error('client_detail_failed', { code: error.code });
    throw new Error('No se pudo cargar este cliente.');
  }
  if (data === null) return null;
  const portfolio = await loadPortfolio(db, agentId, id);
  return {
    ...data,
    lines: contractedLines(contractedPolicies(portfolio, id)),
    portfolio:
      portfolio === null ? null : await enrichPortfolioCarrierState(db, agentId, portfolio),
  };
}

/** One page of the signed-in agent's clients. */
export async function listClients(
  query: ListQuery,
  offset: number,
  supabase?: Supabase,
): Promise<ClientPage> {
  const reader = await requireCrmReader();
  const [db, carrierSnapshot] = await Promise.all([
    supabase ?? createClient(),
    loadCarrierPolicySnapshot(reader.agentId),
  ]);
  return queryClients(db, reader.agentId, { query, offset, carrierSnapshot });
}

/** The insurers among the signed-in agent's clients. */
export async function listInsurers(supabase?: Supabase): Promise<string[]> {
  const reader = await requireCrmReader();
  return queryInsurers(supabase ?? (await createClient()), reader.agentId);
}

/** Everything the client panel shows, or null when the client is not the agent's. */
export async function loadClientDetail(
  id: string,
  supabase?: Supabase,
): Promise<ClientDetail | null> {
  const reader = await requireCrmReader();
  const record = await queryClientRecord(supabase ?? (await createClient()), reader.agentId, id);
  if (record === null) return null;
  const links = !reader.hasBotEngine
    ? EMPTY_CONTACT_LINKS
    : reader.engineSession.ok
      ? await contactLinks(record, reader.engineSession.value)
      : {
          ids: [],
          message: ISSUE_TEXT[reader.engineSession.error],
          mfa: reader.engineSession.error === 'mfa',
        };
  return { ...record, canEditCommercial: true, links };
}
