import 'server-only';

// "Por atender": conversations that need César, longest waiting first. A unique exact international
// phone may suggest an existing contact visually. Every other case has its own virtual row; reading
// this list never creates contacts, identities or canonical links.
import type { SupabaseClient } from '@supabase/supabase-js';
import type { ConversationStatusRow } from '@insurance-agent-platform/contracts';
import { listCases } from '@/lib/engine-portal/case-file';
import type { PortalIssue, PortalResult } from '@/lib/engine-portal/result';
import type { PortalSession } from '@/lib/engine-portal/server';
import { logger } from '@/platform/logger';
import type { Database } from '@/types/database';
import { phoneKey, reasonOf, type AttentionInfo, type Reason } from './attention-reasons';
import type { ClientRow } from './clients-data';
import type { AttentionFilter } from './list-query';

type Db = SupabaseClient<Database>;
type Contact = Omit<ClientRow, 'policy'>;
const ROW_COLUMNS = 'id, name, wa_id, phone, client_type, insurers';

export interface Attention {
  /** How many conversations wait for each reason, for the tab and its filters. */
  readonly counts: Readonly<Record<Reason, number>>;
  /** One client may have conversations in several queues, at different positions. */
  readonly byReason?: Partial<Record<Reason, { id: string; since: string | null }[]>> | undefined;
  /** Only on the "Por atender" tab: the clients, longest waiting first, and why each one is there. */
  readonly rows: ClientRow[];
  readonly info: Readonly<Record<string, AttentionInfo>>;
  readonly issue?: PortalIssue | undefined;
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
async function waitingCases(
  session: PortalResult<PortalSession>,
): Promise<PortalResult<Waiting[]>> {
  if (!session.ok) return session;
  const cases = await listCases(session.value.client, session.value.tenantId);
  if (!cases.ok) {
    // 'mfa' is expected while 2FA is paused: the bot cases need AAL2 and the banner already says so.
    if (cases.error !== 'mfa') logger.error('attention_cases_failed', { error: cases.error });
    return cases;
  }
  return {
    ok: true,
    value: cases.value
      .flatMap((row) => {
        const reason = reasonOf(row);
        return reason === null ? [] : [{ row, reason }];
      })
      .sort((a, b) => waitedSince(a) - waitedSince(b)),
  };
}

function countByReason(waiting: Waiting[]): Record<Reason, number> {
  const counts: Record<Reason, number> = { te_busca: 0, cotizar: 0, pausa: 0 };
  for (const w of waiting) counts[w.reason] += 1;
  return counts;
}

/** Only an unambiguous exact international phone can suggest an existing contact. */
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
    .in(
      'wa_id',
      keys.flatMap((key) => [key, `+${key}`]),
    );
  if (error !== null) {
    logger.error('attention_clients_failed', { error });
    throw new Error('No se pudieron cargar los clientes por atender.');
  }
  const byKey = new Map<string, Contact | undefined>();
  for (const c of data) {
    const key = phoneKey(c.wa_id);
    if (key !== null) byKey.set(key, byKey.has(key) ? undefined : c);
  }
  return new Map(
    [...byKey].flatMap(([key, contact]) => (contact === undefined ? [] : [[key, contact]])),
  );
}

function virtualCase(row: ConversationStatusRow): ClientRow {
  return {
    id: `case:${row.conversation_id}`,
    name: 'Conversación de WhatsApp',
    wa_id: row.customer_whatsapp,
    client_type: 'prospecto',
    insurers: [],
    policy: null,
  };
}

async function rowsFor(
  db: Db,
  agentId: string,
  shown: Waiting[],
): Promise<Omit<Attention, 'counts'>> {
  const keys = [...new Set(shown.flatMap((w) => phoneKey(w.row.customer_whatsapp) ?? []))];
  const clients = await clientsByPhone(db, agentId, keys);
  const rows: ClientRow[] = [];
  const info: Record<string, AttentionInfo> = {};
  const byReason: NonNullable<Attention['byReason']> = {};
  const seen = new Set<string>();
  for (const w of shown) {
    const contact = clients.get(phoneKey(w.row.customer_whatsapp) ?? '');
    const client = contact === undefined ? virtualCase(w.row) : { ...contact, policy: null };
    const key = w.reason + client.id;
    if (!seen.has(key)) {
      (byReason[w.reason] ??= []).push({ id: client.id, since: w.row.last_customer_message_at });
      seen.add(key);
    }
    if (client.id in info) continue;
    rows.push(client);
    info[client.id] = {
      reason: w.reason,
      since: w.row.last_customer_message_at,
      ...(contact === undefined ? { conversationId: w.row.conversation_id } : {}),
    };
  }
  return { rows, info, byReason };
}

export const EMPTY_ATTENTION: Attention = {
  counts: { te_busca: 0, cotizar: 0, pausa: 0 },
  rows: [],
  info: {},
};

/**
 * The counts for the tab and, when the "Por atender" tab is open (filter set), its rows. `db` is the
 * agent's own client (RLS) or the service client for an admin's "ver como"; `session` reads the engine
 * as that agent. When `hasBotEngine` is explicitly false (CRM-only agent), degrades cleanly with zero
 * engine calls and no error banner.
 */
export async function loadAttention(input: {
  db: Db;
  agentId: string;
  session: PortalResult<PortalSession>;
  filter: AttentionFilter | null;
  hasBotEngine?: boolean | undefined;
}): Promise<Attention> {
  if (input.hasBotEngine === false) return EMPTY_ATTENTION;
  const found = await waitingCases(input.session);
  if (!found.ok) return { counts: countByReason([]), rows: [], info: {}, issue: found.error };
  const waiting = found.value;
  const counts = countByReason(waiting);
  if (input.filter === null) return { counts, rows: [], info: {} };
  const shown = waiting.filter((w) => input.filter === 'todas' || w.reason === input.filter);
  return { counts, ...(await rowsFor(input.db, input.agentId, shown)) };
}
