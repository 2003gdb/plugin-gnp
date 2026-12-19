import 'server-only';

// Server data loader for the Momento 2 attention queue and carrier policy snapshot.
// Carrier observation tables and client_followups are service_role-only (migration #15);
// every query explicitly scopes by agent_id and ignores rolled-back uploads.
import { createAdminClient } from '@/lib/supabase/admin';
import type { AttentionInfo } from './attention-reasons';
import {
  allRows,
  fetchPolicyCancellations,
  fetchReceipts,
  fetchRenewals,
  fetchUploadScope,
  isMissingColumn,
  type AdminDb,
} from './attention-observations-data';
import { buildAttentionQueue } from './attention-queue';
import { loadActiveObservations, type ActiveObservations } from './carrier-observations-cache';
import type {
  AttentionQueue,
  BuildAttentionQueueInput,
  QueueBotCaseRow,
  QueueContactRow,
  QueueFollowupRow,
  QueuePolicyPersonRow,
  QueuePolicyRow,
} from './attention-queue-types';
import {
  buildCarrierPolicySnapshot,
  EMPTY_CARRIER_SNAPSHOT,
  withUnconfirmedPayments,
  type CarrierPolicySnapshot,
} from './carrier-status';

function parseFollowupStatus(raw: string | null | undefined): 'contactado' | 'atendido' {
  return raw === 'contactado' ? 'contactado' : 'atendido';
}

/** One snapshot per kept set of observations: built once, shared by every request that reuses it. */
const snapshots = new WeakMap<ActiveObservations, CarrierPolicySnapshot>();

function snapshotOf(observations: ActiveObservations): CarrierPolicySnapshot {
  const hit = snapshots.get(observations);
  if (hit !== undefined) return hit;
  const { receipts, renewals, cancellations, previousPending } = observations;
  const snapshot = withUnconfirmedPayments(
    buildCarrierPolicySnapshot([...receipts], [...renewals], [...cancellations]),
    [...previousPending],
  );
  snapshots.set(observations, snapshot);
  return snapshot;
}

async function loadSnapshot(
  agentId: string,
  policyNumbers?: readonly string[],
): Promise<CarrierPolicySnapshot> {
  const db = createAdminClient();
  if (policyNumbers === undefined) {
    const observations = await loadActiveObservations(db, agentId);
    if (observations === null || observations.scope.rows.length === 0)
      return EMPTY_CARRIER_SNAPSHOT;
    return snapshotOf(observations);
  }
  const scope = await fetchUploadScope(db, agentId);
  if (scope === null || scope.rows.length === 0) return EMPTY_CARRIER_SNAPSHOT;
  const [receipts, previousPending, renewals, cancellations] = await Promise.all([
    fetchReceipts(
      db,
      { agentId, uploadIds: scope.receiptUploadIds, policyNumbers },
      scope.receiptCutoffByUpload,
    ),
    fetchReceipts(db, { agentId, uploadIds: scope.supersededPendingUploadIds, policyNumbers }),
    fetchRenewals(db, { agentId, uploadIds: scope.renewalUploadIds, policyNumbers }, scope.renewalCutoffByUpload),
    fetchPolicyCancellations(db, {
      agentId,
      uploadIds: scope.cancellationUploadIds,
      policyNumbers,
    }),
  ]);
  return withUnconfirmedPayments(
    buildCarrierPolicySnapshot(receipts, renewals, cancellations),
    previousPending,
  );
}

/**
 * Loads the deduplicated carrier observation snapshot for one agent (for client-list classification).
 * Fails closed to an empty snapshot only if no active uploads exist.
 */
export function loadCarrierPolicySnapshot(agentId: string): Promise<CarrierPolicySnapshot> {
  return loadSnapshot(agentId);
}

/** Loads the carrier observation snapshot for a subset of policy numbers (used by the client drawer). */
export async function loadCarrierSnapshotForPolicies(
  agentId: string,
  policyNumbers: readonly string[],
): Promise<CarrierPolicySnapshot> {
  if (policyNumbers.length === 0) return EMPTY_CARRIER_SNAPSHOT;
  return loadSnapshot(agentId, policyNumbers);
}

async function fetchFollowups(db: AdminDb, agentId: string): Promise<QueueFollowupRow[]> {
  try {
    const raw = await allRows(
      (from, to) =>
        db
          .from('client_followups')
          .select(
            'item_key, contact_id, policy_id, reason, status, contacted_at, resolved_at, snooze_until, undone_at',
          )
          .eq('agent_id', agentId)
          .order('id')
          .range(from, to),
      'client_followups',
    );
    return raw.map((row) => ({
      ...row,
      status: parseFollowupStatus(row.status),
    }));
  } catch (error: unknown) {
    if (!(error instanceof Error) || !isMissingColumn(error.cause)) throw error;
    const legacy = await allRows(
      (from, to) =>
        db
          .from('client_followups')
          .select('item_key, contact_id, policy_id, reason, contacted_at, snooze_until, undone_at')
          .eq('agent_id', agentId)
          .order('id')
          .range(from, to),
      'client_followups',
    );
    return legacy.map((row) => ({ ...row, status: 'atendido', resolved_at: null }));
  }
}

async function loadQueuePolicies(
  db: AdminDb,
  agentId: string,
  hasCarrierTracking: boolean,
): Promise<QueuePolicyRow[]> {
  if (hasCarrierTracking) {
    return allRows(
      (from, to) =>
        db
          .from('policies')
          .select(
            'id, insurer, policy_number, previous_policy_number, renewal_policy_number, line, end_on, cancelled, cancel_date, payment_frequency, total_premium',
          )
          .eq('agent_id', agentId)
          .order('id')
          .range(from, to),
      'policies',
    );
  }
  const policies = await allRows(
    (from, to) =>
      db
        .from('policies')
        .select(
          'id, insurer, policy_number, previous_policy_number, renewal_policy_number, end_on, cancelled, cancel_date, payment_frequency, total_premium',
        )
        .eq('agent_id', agentId)
        .order('id')
        .range(from, to),
    'policies',
  );
  return policies.map((policy) => ({ ...policy, line: null }));
}

async function fetchPortfolioTables(
  db: AdminDb,
  agentId: string,
  hasCarrierTracking: boolean,
): Promise<{
  readonly policies: QueuePolicyRow[];
  readonly policyPeople: QueuePolicyPersonRow[];
  readonly contacts: QueueContactRow[];
  readonly followups: QueueFollowupRow[];
}> {
  const [policies, policyPeople, contacts, followups] = await Promise.all([
    loadQueuePolicies(db, agentId, hasCarrierTracking),
    allRows<QueuePolicyPersonRow>(
      (from, to) =>
        db
          .from('policy_people')
          .select('policy_id, contact_id, role')
          .eq('agent_id', agentId)
          .order('policy_id')
          .range(from, to),
      'policy_people',
    ),
    allRows<QueueContactRow>(
      (from, to) =>
        db
          .from('contacts')
          .select('id, name, phone, wa_id')
          .eq('agent_id', agentId)
          .order('id')
          .range(from, to),
      'contacts',
    ),
    hasCarrierTracking ? fetchFollowups(db, agentId) : Promise.resolve([]),
  ]);
  return { policies, policyPeople, contacts, followups };
}

interface BotAttentionInput {
  readonly rows: readonly {
    readonly id: string;
    readonly name: string;
    readonly wa_id: string | null;
  }[];
  readonly info: Readonly<Record<string, AttentionInfo>>;
}

/** Converts engine `Attention` bot cases into `QueueBotCaseRow[]` for Momento 2. */
export function toBotCaseRows(attention: BotAttentionInput): QueueBotCaseRow[] {
  const rows: QueueBotCaseRow[] = [];
  for (const client of attention.rows) {
    const info = attention.info[client.id];
    if (info === undefined) continue;
    const isVirtual = client.id.startsWith('case:');
    const conversationId = info.conversationId ?? (isVirtual ? client.id.slice(5) : client.id);
    rows.push({
      conversationId,
      contactId: isVirtual ? null : client.id,
      clientName: client.name !== '' ? client.name : (client.wa_id ?? 'Conversación'),
      phone: client.wa_id,
      reason: info.reason,
      since: info.since,
    });
  }
  return rows;
}

/** Loads all data needed for Momento 2 and builds the sorted 3-milestone attention queue. */
export async function loadAttentionQueue(
  agentId: string,
  options?: {
    readonly hasBotEngine?: boolean | undefined;
    readonly botCases?: readonly QueueBotCaseRow[] | undefined;
    readonly today?: string | undefined;
    /** Inputs already being loaded, so callers can start them alongside their own reads. */
    readonly inputs?: Promise<AttentionInputs> | undefined;
  },
): Promise<AttentionQueue> {
  return buildAttentionQueue({
    today: options?.today,
    ...(await (options?.inputs ?? loadAttentionInputs(agentId))),
    hasBotEngine: options?.hasBotEngine ?? false,
    botCases: options?.botCases,
  });
}

export type AttentionInputs = Omit<BuildAttentionQueueInput, 'today' | 'hasBotEngine' | 'botCases'>;

/** The carrier and portfolio rows the attention queue is built from (also read by Finanzas). */
export async function loadAttentionInputs(agentId: string): Promise<AttentionInputs> {
  const db = createAdminClient();
  const [observations, portfolio] = await Promise.all([
    loadActiveObservations(db, agentId),
    // Whether carrier tracking is installed only changes how followups are read: assume it is.
    fetchPortfolioTables(db, agentId, true),
  ]);
  return {
    uploads: observations?.scope.rows ?? [],
    receipts: [...(observations?.receipts ?? [])],
    renewals: [...(observations?.renewals ?? [])],
    policyCancellations: [...(observations?.cancellations ?? [])],
    ...portfolio,
  };
}
