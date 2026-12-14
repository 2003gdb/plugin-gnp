import 'server-only';

// Server data loader for the Momento 2 attention queue and carrier policy snapshot.
// Carrier observation tables and client_followups are service_role-only (migration #15);
// every query explicitly scopes by agent_id and ignores rolled-back uploads.
import type { CarrierReportKind } from '@/lib/carrier-import/types';
import { createAdminClient } from '@/lib/supabase/admin';
import { logger } from '@/platform/logger';
import type { AttentionInfo } from './attention-reasons';
import {
  buildAttentionQueue,
  type AttentionQueue,
  type BuildAttentionQueueInput,
  type QueueBotCaseRow,
  type QueueContactRow,
  type QueueFollowupRow,
  type QueuePolicyPersonRow,
  type QueuePolicyRow,
  type QueueReceiptRow,
  type QueueRenewalRow,
  type QueueUploadRow,
} from './attention-queue';
import {
  buildCarrierPolicySnapshot,
  EMPTY_CARRIER_SNAPSHOT,
  type CarrierPolicySnapshot,
  type ReceiptObservationSummary,
  type RenewalObservationSummary,
} from './carrier-status';

type AdminDb = ReturnType<typeof createAdminClient>;

const BATCH_SIZE = 1000;

async function allRows<T>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
  what: string,
): Promise<T[]> {
  const rows: T[] = [];
  for (let offset = 0; ; offset += BATCH_SIZE) {
    const { data, error } = await page(offset, offset + BATCH_SIZE - 1);
    if (error !== null || data === null) {
      if (what !== 'carrier_uploads' || !isMissingRelation(error)) {
        logger.error('attention_queue_read_failed', { what });
      }
      throw new Error('No se pudo cargar la cola de atención.', { cause: error });
    }
    rows.push(...data);
    if (data.length < BATCH_SIZE) return rows;
  }
}

function parseReportKind(raw: string): CarrierReportKind | null {
  if (
    raw === 'pending_receipts' ||
    raw === 'paid_receipts' ||
    raw === 'cancelled_receipts' ||
    raw === 'renewals'
  ) {
    return raw;
  }
  return null;
}

function parseReceiptKind(raw: string): ReceiptObservationSummary['report_kind'] | null {
  if (raw === 'pending_receipts' || raw === 'paid_receipts' || raw === 'cancelled_receipts') {
    return raw;
  }
  return null;
}

function parseChannel(raw: string): ReceiptObservationSummary['channel'] {
  if (raw === 'bank_debit' || raw === 'agent_collection') return raw;
  return 'unknown';
}

function parseRenewalStatus(raw: string): RenewalObservationSummary['renewal_status'] {
  if (
    raw === 'renovada' ||
    raw === 'sin_renovacion_agil' ||
    raw === 'cancelada_no_renovable' ||
    raw === 'por_renovar'
  ) {
    return raw;
  }
  return 'otro';
}

interface ActiveUploadsResult {
  readonly ids: ReadonlySet<string>;
  readonly rows: readonly QueueUploadRow[];
}

function isMissingRelation(cause: unknown): boolean {
  return (
    typeof cause === 'object' &&
    cause !== null &&
    'code' in cause &&
    (cause.code === 'PGRST205' || cause.code === '42P01')
  );
}

function isMissingColumn(cause: unknown): boolean {
  return (
    typeof cause === 'object' &&
    cause !== null &&
    'code' in cause &&
    (cause.code === '42703' || cause.code === 'PGRST204')
  );
}

function parseFollowupStatus(raw: string | null | undefined): 'contactado' | 'atendido' {
  return raw === 'contactado' ? 'contactado' : 'atendido';
}

async function fetchActiveUploads(
  db: AdminDb,
  agentId: string,
): Promise<ActiveUploadsResult | null> {
  const raw = await allRows(
    (from, to) =>
      db
        .from('carrier_uploads')
        .select('id, report_kind, uploaded_at')
        .eq('agent_id', agentId)
        .is('rolled_back_at', null)
        .order('uploaded_at', { ascending: false })
        .range(from, to),
    'carrier_uploads',
  ).catch((error: unknown) => {
    if (error instanceof Error && isMissingRelation(error.cause)) return null;
    throw error;
  });
  // The earlier portal history has no carrier tracking. Staged pilot evidence uses separate tables.
  if (raw === null) return null;
  const ids = new Set<string>();
  const rows: QueueUploadRow[] = [];
  for (const row of raw) {
    const kind = parseReportKind(row.report_kind);
    if (kind === null) continue;
    ids.add(row.id);
    rows.push({ report_kind: kind, uploaded_at: row.uploaded_at });
  }
  return { ids, rows };
}

async function fetchActiveReceipts(
  db: AdminDb,
  agentId: string,
  scope: { readonly uploadIds: ReadonlySet<string>; readonly policyNumbers?: readonly string[] },
): Promise<QueueReceiptRow[]> {
  if (scope.uploadIds.size === 0 || scope.policyNumbers?.length === 0) {
    return [];
  }
  const raw = await allRows((from, to) => {
    const q = db
      .from('carrier_receipt_observations')
      .select(
        'upload_id, carrier, report_kind, policy_number, external_folio, line, client_name, amount_centavos, currency, period_start, period_end, channel, carrier_status, raw_carrier_status, paid_on, cancelled_on, is_additional_contribution, observed_at',
      )
      .eq('agent_id', agentId);
    const scoped =
      scope.policyNumbers === undefined ? q : q.in('policy_number', [...scope.policyNumbers]);
    return scoped
      .order('observed_at', { ascending: true })
      .order('id', { ascending: true })
      .range(from, to);
  }, 'carrier_receipt_observations');
  const rows: QueueReceiptRow[] = [];
  for (const r of raw) {
    if (!scope.uploadIds.has(r.upload_id)) continue;
    const kind = parseReceiptKind(r.report_kind);
    if (kind === null) continue;
    rows.push({
      carrier: r.carrier,
      report_kind: kind,
      policy_number: r.policy_number,
      external_folio: r.external_folio,
      line: r.line,
      client_name: r.client_name,
      amount_centavos: r.amount_centavos,
      currency: r.currency,
      period_start: r.period_start,
      period_end: r.period_end,
      channel: parseChannel(r.channel),
      carrier_status: r.carrier_status,
      raw_carrier_status: r.raw_carrier_status,
      paid_on: r.paid_on,
      cancelled_on: r.cancelled_on,
      is_additional_contribution: r.is_additional_contribution,
      observed_at: r.observed_at,
    });
  }
  return rows;
}

async function fetchActiveRenewals(
  db: AdminDb,
  agentId: string,
  scope: { readonly uploadIds: ReadonlySet<string>; readonly policyNumbers?: readonly string[] },
): Promise<QueueRenewalRow[]> {
  if (scope.uploadIds.size === 0 || scope.policyNumbers?.length === 0) {
    return [];
  }
  const raw = await allRows((from, to) => {
    const q = db
      .from('carrier_renewal_observations')
      .select(
        'upload_id, carrier, policy_number, renewed_policy_number, line, client_name, vehicle_description, renewal_status, rejection_reason, start_on, end_on, payment_frequency, channel, previous_premium_centavos, new_premium_centavos, observed_at',
      )
      .eq('agent_id', agentId);
    const scoped =
      scope.policyNumbers === undefined ? q : q.in('policy_number', [...scope.policyNumbers]);
    return scoped
      .order('observed_at', { ascending: true })
      .order('id', { ascending: true })
      .range(from, to);
  }, 'carrier_renewal_observations');
  const rows: QueueRenewalRow[] = [];
  for (const r of raw) {
    if (!scope.uploadIds.has(r.upload_id)) continue;
    rows.push({
      carrier: r.carrier,
      policy_number: r.policy_number,
      renewed_policy_number: r.renewed_policy_number,
      line: r.line,
      client_name: r.client_name,
      vehicle_description: r.vehicle_description,
      renewal_status: parseRenewalStatus(r.renewal_status),
      rejection_reason: r.rejection_reason,
      start_on: r.start_on,
      end_on: r.end_on,
      payment_frequency: r.payment_frequency,
      channel: parseChannel(r.channel),
      previous_premium_centavos: r.previous_premium_centavos,
      new_premium_centavos: r.new_premium_centavos,
      observed_at: r.observed_at,
    });
  }
  return rows;
}

/**
 * Loads the deduplicated carrier observation snapshot for one agent (for client-list classification).
 * Fails closed to an empty snapshot only if no active uploads exist.
 */
export async function loadCarrierPolicySnapshot(agentId: string): Promise<CarrierPolicySnapshot> {
  const db = createAdminClient();
  const uploads = await fetchActiveUploads(db, agentId);
  if (uploads === null || uploads.ids.size === 0) return EMPTY_CARRIER_SNAPSHOT;
  const [receipts, renewals] = await Promise.all([
    fetchActiveReceipts(db, agentId, { uploadIds: uploads.ids }),
    fetchActiveRenewals(db, agentId, { uploadIds: uploads.ids }),
  ]);
  return buildCarrierPolicySnapshot(receipts, renewals);
}

/** Loads the carrier observation snapshot for a subset of policy numbers (used by the client drawer). */
export async function loadCarrierSnapshotForPolicies(
  agentId: string,
  policyNumbers: readonly string[],
): Promise<CarrierPolicySnapshot> {
  if (policyNumbers.length === 0) return EMPTY_CARRIER_SNAPSHOT;
  const db = createAdminClient();
  const uploads = await fetchActiveUploads(db, agentId);
  if (uploads === null || uploads.ids.size === 0) return EMPTY_CARRIER_SNAPSHOT;
  const [receipts, renewals] = await Promise.all([
    fetchActiveReceipts(db, agentId, { uploadIds: uploads.ids, policyNumbers }),
    fetchActiveRenewals(db, agentId, { uploadIds: uploads.ids, policyNumbers }),
  ]);
  return buildCarrierPolicySnapshot(receipts, renewals);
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
  },
): Promise<AttentionQueue> {
  return buildAttentionQueue({
    today: options?.today,
    ...(await loadAttentionInputs(agentId)),
    hasBotEngine: options?.hasBotEngine ?? false,
    botCases: options?.botCases,
  });
}

/** The carrier and portfolio rows the attention queue is built from (also read by Finanzas). */
export async function loadAttentionInputs(
  agentId: string,
): Promise<Omit<BuildAttentionQueueInput, 'today' | 'hasBotEngine' | 'botCases'>> {
  const db = createAdminClient();
  const uploads = await fetchActiveUploads(db, agentId);
  const ids = uploads?.ids ?? new Set<string>();
  const [receipts, renewals, portfolio] = await Promise.all([
    fetchActiveReceipts(db, agentId, { uploadIds: ids }),
    fetchActiveRenewals(db, agentId, { uploadIds: ids }),
    fetchPortfolioTables(db, agentId, uploads !== null),
  ]);
  return { uploads: uploads?.rows ?? [], receipts, renewals, ...portfolio };
}
