import 'server-only';

// Reads for the clients page: one page of the list, and the full detail of one client. Both run with
// the signed in agent's client, so RLS keeps them to the agent's own rows.
import { formatMessageTime } from '@/components/crm/format';
import { createClient } from '@/lib/supabase/server';
import { logger } from '@/platform/logger';
import type { Contact, Message } from '@/types';
import { searchPattern } from './list-query';
import type { ListQuery } from './list-query';

export const PAGE_SIZE = 50;
const MESSAGE_LIMIT = 200;

type Supabase = Awaited<ReturnType<typeof createClient>>;

export type ClientRow = Pick<
  Contact,
  'id' | 'name' | 'wa_id' | 'stage' | 'client_type' | 'lines' | 'last_contact_at'
>;

export type ClientDetail = Pick<
  Contact,
  | 'id'
  | 'name'
  | 'wa_id'
  | 'stage'
  | 'data'
  | 'bot_paused'
  | 'client_type'
  | 'lines'
  | 'next_contact_on'
  | 'policy_number'
  | 'policy_start_on'
  | 'coverage'
  | 'rfc'
  | 'vin'
  | 'plates'
> & {
  messages: Pick<Message, 'id' | 'sender' | 'body' | 'created_at' | 'status' | 'error'>[];
  lastContact: string | null;
};

const ROW_COLUMNS = 'id, name, wa_id, stage, client_type, lines, last_contact_at';
const DETAIL_COLUMNS =
  'id, name, wa_id, stage, data, bot_paused, client_type, lines, next_contact_on, policy_number, policy_start_on, coverage, rfc, vin, plates, last_contact_at';

/** One page of clients, newest conversation first. `offset` counts rows already shown. */
export async function listClients(
  query: ListQuery,
  offset: number,
  supabase?: Supabase,
): Promise<{ rows: ClientRow[]; more: boolean }> {
  const db = supabase ?? (await createClient());
  // One extra row tells whether another page exists, without counting the table.
  let q = db
    .from('contacts')
    .select(ROW_COLUMNS)
    .order('last_message_at', { ascending: false, nullsFirst: false })
    .order('created_at', { ascending: false })
    .range(offset, offset + PAGE_SIZE);
  if (query.type !== null) q = q.eq('client_type', query.type);
  if (query.stage !== null) q = q.eq('stage', query.stage);
  const pattern = searchPattern(query.q);
  if (pattern !== null) q = q.ilike('search_text', pattern);
  const { data, error } = await q;
  if (error !== null) {
    logger.error('clients_list_failed', { error });
    throw new Error('No se pudieron cargar tus clientes.');
  }
  return { rows: data.slice(0, PAGE_SIZE), more: data.length > PAGE_SIZE };
}

/** Everything the client panel shows, or null when the client is not the agent's. */
export async function loadClientDetail(
  id: string,
  supabase?: Supabase,
): Promise<ClientDetail | null> {
  const db = supabase ?? (await createClient());
  const [contactRes, messagesRes] = await Promise.all([
    db.from('contacts').select(DETAIL_COLUMNS).eq('id', id).maybeSingle(),
    db
      .from('messages')
      .select('id, sender, body, created_at, status, error')
      .eq('contact_id', id)
      .order('created_at', { ascending: false })
      .limit(MESSAGE_LIMIT),
  ]);
  if (contactRes.error !== null || messagesRes.error !== null) {
    logger.error('client_detail_failed', { error: contactRes.error ?? messagesRes.error });
    throw new Error('No se pudo cargar este cliente.');
  }
  if (contactRes.data === null) return null;
  const { last_contact_at: lastAt, ...contact } = contactRes.data;
  return {
    ...contact,
    messages: [...messagesRes.data].reverse(), // oldest first
    lastContact: lastAt !== null ? formatMessageTime(lastAt) : null,
  };
}
