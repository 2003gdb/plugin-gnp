import 'server-only';

// "Por atender": the bot conversations that need César, as rows of the clients table. Each conversation
// is matched to a client by phone (last 10 digits). Authorized views can create a prospect when
// no client matches. Read-only views keep the conversation count and omit a row until a client exists.
// Existing clients are shown longest waiting first.
import type { SupabaseClient } from '@supabase/supabase-js';
import type { ConversationStatusRow } from '@insurance-agent-platform/contracts';
import { listCases } from '@/lib/engine-portal/case-file';
import type { PortalResult } from '@/lib/engine-portal/result';
import type { PortalSession } from '@/lib/engine-portal/server';
import { logger } from '@/platform/logger';
import type { Database } from '@/types/database';
import { phoneKey, reasonOf, type AttentionInfo, type Reason } from './attention-reasons';
import type { ClientRow } from './clients-data';
import type { AttentionFilter } from './list-query';

type Db = SupabaseClient<Database>;
type Contact = Omit<ClientRow, 'policy' | 'quoteStatus'>;
const ROW_COLUMNS = 'id, name, wa_id, client_type, insurers';

export interface Attention {
  /** How many conversations wait for each reason, for the tab and its filters. */
  readonly counts: Readonly<Record<Reason, number>>;
  /** One client may have conversations in several queues, at different positions. */
  readonly byReason?: Partial<Record<Reason, { id: string; since: string | null }[]>> | undefined;
  readonly addedProspects?: boolean | undefined;
  /** Only on the "Por atender" tab: the clients, longest waiting first, and why each one is there. */
  readonly rows: ClientRow[];
  readonly info: Readonly<Record<string, AttentionInfo>>;
}
interface Waiting {
  readonly row: ConversationStatusRow;
  readonly reason: Reason;
}

const waitedSince = (w: Waiting): number =>
  w.row.last_customer_message_at === null
    ? Number.POSITIVE_INFINITY
    : Date.parse(w.row.last_customer_message_at);

/** The conversations that need César, longest waiting first. A failed read shows an empty tab. */
async function waitingCases(session: PortalResult<PortalSession>): Promise<Waiting[]> {
  if (!session.ok) return [];
  const cases = await listCases(session.value.client, session.value.tenantId);
  if (!cases.ok) {
    logger.error('attention_cases_failed', { error: cases.error });
    return [];
  }
  return cases.value
    .flatMap((row) => {
      const reason = reasonOf(row);
      return reason === null ? [] : [{ row, reason }];
    })
    .sort((a, b) => waitedSince(a) - waitedSince(b));
}

function countByReason(waiting: Waiting[]): Record<Reason, number> {
  const counts: Record<Reason, number> = { te_busca: 0, cotizar: 0, pausa: 0 };
  for (const w of waiting) counts[w.reason] += 1;
  return counts;
}

/** The agent's clients whose phone ends with one of these 10-digit keys, by key. */
async function clientsByPhone(
  db: Db,
  agentId: string,
  keys: string[],
): Promise<Map<string, Contact>> {
  if (keys.length === 0) return new Map();
  const { data, error } = await db
    .from('contacts')
    .select(ROW_COLUMNS)
    .eq('agent_id', agentId)
    .or(keys.map((k) => `wa_id.like.*${k}`).join(','));
  if (error !== null) {
    logger.error('attention_clients_failed', { error });
    throw new Error('No se pudieron cargar los clientes por atender.');
  }
  const byKey = new Map<string, Contact>();
  for (const c of data) {
    const key = phoneKey(c.wa_id);
    if (key !== null && !byKey.has(key)) byKey.set(key, c);
  }
  return byKey;
}

/** New people who wrote to the bot become prospects, with their WhatsApp number and no name yet. */
async function addProspects(db: Db, agentId: string, phones: string[]): Promise<boolean> {
  const { error } = await db.from('contacts').upsert(
    phones.map((wa_id) => ({
      agent_id: agentId,
      wa_id,
      name: '',
      client_type: 'prospecto' as const,
    })),
    { onConflict: 'agent_id,wa_id', ignoreDuplicates: true },
  );
  if (error !== null) logger.error('attention_prospects_failed', { code: error.code });
  else logger.info('attention_prospects_added', { agentId, count: phones.length });
  return error === null;
}

async function rowsFor(
  { db, agentId, canCreateProspects }: { db: Db; agentId: string; canCreateProspects: boolean },
  shown: Waiting[],
): Promise<Omit<Attention, 'counts'>> {
  const keys = [...new Set(shown.flatMap((w) => phoneKey(w.row.customer_whatsapp) ?? []))];
  let clients = await clientsByPhone(db, agentId, keys);
  const missing = shown.flatMap((w) => {
    const key = phoneKey(w.row.customer_whatsapp);
    return key === null || clients.has(key)
      ? []
      : [(w.row.customer_whatsapp ?? '').replace(/\D/gu, '')];
  });
  let addedProspects = false;
  if (canCreateProspects && missing.length > 0) {
    addedProspects = await addProspects(db, agentId, [...new Set(missing)]);
    clients = await clientsByPhone(db, agentId, keys);
  }
  const rows: ClientRow[] = [];
  const info: Record<string, AttentionInfo> = {};
  const byReason: NonNullable<Attention['byReason']> = {};
  const seen = new Set<string>();
  for (const w of shown) {
    const client = clients.get(phoneKey(w.row.customer_whatsapp) ?? '');
    if (client === undefined) continue;
    const key = w.reason + client.id;
    if (!seen.has(key)) {
      (byReason[w.reason] ??= []).push({ id: client.id, since: w.row.last_customer_message_at });
      seen.add(key);
    }
    if (client.id in info) continue;
    rows.push({ ...client, policy: null, quoteStatus: null });
    info[client.id] = { reason: w.reason, since: w.row.last_customer_message_at };
  }
  return { rows, info, byReason, addedProspects };
}

/**
 * The counts for the tab and, when the "Por atender" tab is open (filter set), its rows. `db` is the
 * agent's own client (RLS) or the service client for an admin's "ver como"; `session` reads the engine
 * as that agent.
 */
export async function loadAttention(input: {
  db: Db;
  agentId: string;
  session: PortalResult<PortalSession>;
  filter: AttentionFilter | null;
  canCreateProspects: boolean;
}): Promise<Attention> {
  const waiting = await waitingCases(input.session);
  const counts = countByReason(waiting);
  if (input.filter === null) return { counts, rows: [], info: {} };
  const shown = waiting.filter((w) => input.filter === 'todas' || w.reason === input.filter);
  return { counts, ...(await rowsFor(input, shown)) };
}
