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
import { requireAgendaReader } from './agenda-session';
import type { PortalSession } from '@/lib/engine-portal/server';
import type { Contact } from '@/types';
import type { Database } from '@/types/database';
import { searchPattern } from './list-query';
import { loadPortfolio } from './portfolio-data';
import type { Portfolio, RowPolicy } from './portfolio-types';
import { rowPolicy } from './portfolio-types';
import { financeToday } from './finance';
import type { ListQuery } from './list-query';

export const PAGE_SIZE = 50;

type Supabase = Awaited<ReturnType<typeof createClient>>;

export type OpenQuoteStatus = 'cotizando' | 'cotizada';

export type ClientRow = Pick<Contact, 'id' | 'name' | 'wa_id' | 'client_type'> & {
  insurers: string[];
  /** Status of the client's newest open quote. */
  quoteStatus: OpenQuoteStatus | null;
  /** The newest current policy, for the "Póliza" column; null when there is none. */
  policy: RowPolicy | null;
};

export type ClientDetail = Pick<
  Contact,
  'id' | 'updated_at' | 'name' | 'wa_id' | 'client_type' | 'lines'
> & {
  links: ContactLinks;
  canEditCommercial: boolean;
  portfolio: Portfolio | null;
};

export interface ContactLinks {
  readonly ids: string[];
  readonly message: string | null;
  readonly mfa: boolean;
}

/**
 * The engine cases of this client, read with the given engine session: the ones linked by hand and the
 * ones whose customer has the client's phone (same last 10 digits).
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
  const byPhone =
    cases.ok && key !== null
      ? cases.value
          .filter((row) => phoneKey(row.customer_whatsapp) === key)
          .map((row) => row.conversation_id)
      : [];
  if (!linked.ok)
    return { ids: byPhone, message: ISSUE_TEXT[linked.error], mfa: linked.error === 'mfa' };
  const byHand = linked.value
    .filter((row) => row.legacy_contact_id === contact.id)
    .map((row) => row.conversation_id);
  return { ids: [...new Set([...byHand, ...byPhone])], message: null, mfa: false };
}

const ROW_COLUMNS = `id, name, wa_id, client_type, insurers,
  policy_people!policy_people_agent_id_contact_id_fkey(
    policies!policy_people_agent_id_policy_id_fkey(insurer, cancelled, start_on, end_on, policy_number, payment_frequency, cancel_ot, cancel_date)
  ), quotes!quotes_agent_id_contact_id_fkey(status)`;
const DETAIL_COLUMNS = 'id, updated_at, name, wa_id, client_type, lines';

type Db = SupabaseClient<Database>;
export interface ClientPage {
  rows: ClientRow[];
  more: boolean;
}
/** The panel's data that does not depend on who is looking (no case links, no edit rights). */
export type ClientRecord = Omit<ClientDetail, 'links' | 'canEditCommercial'>;

/**
 * One page of one agent's clients, newest first. `offset` counts rows already shown. `db`
 * is the signed-in agent's client (RLS) or, for an admin's "ver como", the service client; every query
 * also filters by agent.
 */
export async function queryClients(
  db: Db,
  agentId: string,
  { query, offset }: { query: ListQuery; offset: number },
): Promise<ClientPage> {
  // One extra row tells whether another page exists, without counting the table.
  let q = db
    .from('contacts')
    .select(ROW_COLUMNS)
    .eq('agent_id', agentId)
    // A relative César does not contact himself lives only in the family of the card.
    .eq('direct_contact', true)
    .eq('policy_people.role', 'contratante')
    .in('quotes.status', ['cotizando', 'cotizada'])
    .order('created_at', { referencedTable: 'quotes', ascending: false })
    .order('id', { referencedTable: 'quotes', ascending: false })
    .limit(1, { referencedTable: 'quotes' })
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .range(offset, offset + PAGE_SIZE);
  if (query.type !== null) q = q.eq('client_type', query.type);
  if (query.insurer !== null) q = q.contains('insurers', [query.insurer]);
  const pattern = searchPattern(query.q);
  if (pattern !== null) {
    // Also clients whose cars or policies match (serie, plates, policy number).
    const matches = await db.rpc('agent_portfolio_matches', {
      p_pattern: pattern,
      p_agent: agentId,
    });
    if (matches.error !== null) logger.error('portfolio_matches_failed', { error: matches.error });
    const ids = matches.error === null ? matches.data : [];
    q =
      ids.length === 0
        ? q.ilike('search_text', pattern)
        : q.or(`search_text.ilike.${pattern},id.in.(${ids.join(',')})`);
  }
  const { data, error } = await q;
  if (error !== null) {
    logger.error('clients_list_failed', { error });
    throw new Error('No se pudieron cargar los clientes.');
  }
  const today = financeToday();
  return {
    rows: data.slice(0, PAGE_SIZE).map(({ policy_people, quotes, ...contact }) => {
      const status = quotes[0]?.status;
      return {
        ...contact,
        quoteStatus: status === 'cotizando' || status === 'cotizada' ? status : null,
        policy: rowPolicy(
          policy_people.map(({ policies }) => policies),
          today,
        ),
      };
    }),
    more: data.length > PAGE_SIZE,
  };
}

/**
 * The insurers among one agent's clients, for the filter menu. On a failed read the menu just leaves the
 * insurer section out: the list itself still works.
 */
export async function queryInsurers(db: Db, agentId: string): Promise<string[]> {
  const { data, error } = await db.rpc('agent_insurers', { p_agent: agentId });
  if (error !== null) {
    logger.error('insurers_list_failed', { error });
    return [];
  }
  return data;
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
    logger.error('client_detail_failed', { error });
    throw new Error('No se pudo cargar este cliente.');
  }
  if (data === null) return null;
  return { ...data, portfolio: await loadPortfolio(db, agentId, id) };
}

/** One page of the signed-in agent's clients. */
export async function listClients(
  query: ListQuery,
  offset: number,
  supabase?: Supabase,
): Promise<ClientPage> {
  const reader = await requireAgendaReader();
  return queryClients(supabase ?? (await createClient()), reader.agentId, { query, offset });
}

/** The insurers among the signed-in agent's clients. */
export async function listInsurers(supabase?: Supabase): Promise<string[]> {
  const reader = await requireAgendaReader();
  return queryInsurers(supabase ?? (await createClient()), reader.agentId);
}

/** Everything the client panel shows, or null when the client is not the agent's. */
export async function loadClientDetail(
  id: string,
  supabase?: Supabase,
): Promise<ClientDetail | null> {
  const reader = await requireAgendaReader();
  const record = await queryClientRecord(supabase ?? (await createClient()), reader.agentId, id);
  if (record === null) return null;
  return { ...record, canEditCommercial: true, links: await contactLinks(record, reader.session) };
}
