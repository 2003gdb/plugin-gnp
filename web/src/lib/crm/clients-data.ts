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
import { withPolicies } from './row-policies';
import type { ListQuery } from './list-query';

export const PAGE_SIZE = 50;

type Supabase = Awaited<ReturnType<typeof createClient>>;

export type OpenQuoteStatus = 'cotizando' | 'cotizada';

export type ClientRow = Pick<Contact, 'id' | 'name' | 'wa_id' | 'client_type'> & {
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

const ROW_COLUMNS = 'id, name, wa_id, client_type';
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
  const rows = data.slice(0, PAGE_SIZE);
  const [policies, quotes] = await Promise.all([
    withPolicies(db, agentId, rows),
    latestQuoteStatuses(
      db,
      agentId,
      rows.map((row) => row.id),
    ),
  ]);
  return {
    rows: policies.map((row) => ({ ...row, quoteStatus: quotes.get(row.id) ?? null })),
    more: data.length > PAGE_SIZE,
  };
}

async function latestQuoteStatuses(
  db: Db,
  agentId: string,
  ids: string[],
): Promise<Map<string, OpenQuoteStatus>> {
  const result = new Map<string, OpenQuoteStatus>();
  if (ids.length === 0) return result;
  const { data, error } = await db.rpc('latest_open_quotes', { p_agent: agentId, p_contacts: ids });
  if (error !== null) {
    logger.error('client_quotes_failed', { error });
    throw new Error('No se pudieron cargar las cotizaciones.');
  }
  for (const quote of data) {
    if (quote.status === 'cotizando' || quote.status === 'cotizada')
      result.set(quote.contact_id, quote.status);
  }
  return result;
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
