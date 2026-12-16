import 'server-only';

// Reads carrier observations for the attention queue. Never loads an agent's whole history:
// `selectUploadScope` picks the latest snapshot upload per report and a date window for events.
import type { CarrierReportKind } from '@/lib/carrier-import/types';
import type { createAdminClient } from '@/lib/supabase/admin';
import { logger } from '@/platform/logger';
import type {
  QueuePolicyCancellationRow,
  QueueReceiptRow,
  QueueRenewalRow,
} from './attention-queue-types';
import { selectUploadScope, type UploadMeta, type UploadScope } from './attention-upload-scope';
import { mexicoToday } from './carrier-status';
import { policyNumberKey } from './carrier-keys';
import { readGraceEnd } from './receipt-grace';

export type AdminDb = ReturnType<typeof createAdminClient>;

const BATCH_SIZE = 1000;
const ID_CHUNK = 40;
const QUIET_WHEN_MISSING = new Set(['carrier_uploads', 'carrier_policy_observations']);

export function isMissingRelation(cause: unknown): boolean {
  return (
    typeof cause === 'object' &&
    cause !== null &&
    'code' in cause &&
    (cause.code === 'PGRST205' || cause.code === '42P01')
  );
}

export function isMissingColumn(cause: unknown): boolean {
  return (
    typeof cause === 'object' &&
    cause !== null &&
    'code' in cause &&
    (cause.code === '42703' || cause.code === 'PGRST204')
  );
}

export async function allRows<T>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
  what: string,
): Promise<T[]> {
  const rows: T[] = [];
  for (let offset = 0; ; offset += BATCH_SIZE) {
    const { data, error } = await page(offset, offset + BATCH_SIZE - 1);
    if (error !== null || data === null) {
      if (!QUIET_WHEN_MISSING.has(what) || !isMissingRelation(error)) {
        logger.error('attention_queue_read_failed', { what });
      }
      throw new Error('No se pudo cargar la cola de atención.', { cause: error });
    }
    rows.push(...data);
    if (data.length < BATCH_SIZE) return rows;
  }
}

function chunk<T>(items: readonly T[]): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += ID_CHUNK) out.push(items.slice(i, i + ID_CHUNK));
  return out;
}

function parseReportKind(raw: string): CarrierReportKind | null {
  if (
    raw === 'pending_receipts' ||
    raw === 'paid_receipts' ||
    raw === 'cancelled_receipts' ||
    raw === 'renewals' ||
    raw === 'policy_cancellations' ||
    raw === 'issued_policies'
  ) {
    return raw;
  }
  return null;
}

function parseReceiptKind(raw: string): QueueReceiptRow['report_kind'] | null {
  if (raw === 'pending_receipts' || raw === 'paid_receipts' || raw === 'cancelled_receipts') {
    return raw;
  }
  return null;
}

function parseChannel(raw: string): QueueReceiptRow['channel'] {
  if (raw === 'bank_debit' || raw === 'agent_collection') return raw;
  return 'unknown';
}

function parseRenewalStatus(raw: string): QueueRenewalRow['renewal_status'] {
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

interface RawUpload {
  readonly id: string;
  readonly carrier: string;
  readonly report_kind: string;
  readonly source_report: string | null;
  readonly source_as_of?: string | null | undefined;
  readonly uploaded_at: string;
}

function loadUploads(db: AdminDb, agentId: string, withCutoff = true): Promise<RawUpload[]> {
  return allRows((from, to) => {
    const table = db.from('carrier_uploads');
    const selected = withCutoff
      ? table.select('id, carrier, report_kind, source_report, source_as_of, uploaded_at')
      : table.select('id, carrier, report_kind, source_report, uploaded_at');
    return selected.eq('agent_id', agentId)
      .is('rolled_back_at', null)
      .order('uploaded_at', { ascending: false })
      .range(from, to);
  }, 'carrier_uploads');
}

/** Same read for a database without the multi-carrier migration yet (no `source_report`). */
async function loadUploadsLegacy(db: AdminDb, agentId: string): Promise<RawUpload[]> {
  const rows = await allRows(
    (from, to) =>
      db
        .from('carrier_uploads')
        .select('id, carrier, report_kind, uploaded_at')
        .eq('agent_id', agentId)
        .is('rolled_back_at', null)
        .order('uploaded_at', { ascending: false })
        .range(from, to),
    'carrier_uploads',
  );
  return rows.map((row) => ({ ...row, source_report: null }));
}

/** Active (not rolled back) uploads, metadata only. `null` when carrier tracking is not installed. */
export async function fetchUploadScope(db: AdminDb, agentId: string): Promise<UploadScope | null> {
  let raw: RawUpload[];
  try {
    raw = await loadUploads(db, agentId);
  } catch (error: unknown) {
    if (!(error instanceof Error)) throw error;
    if (isMissingRelation(error.cause)) return null;
    if (!isMissingColumn(error.cause)) throw error;
    try {
      raw = await loadUploads(db, agentId, false);
    } catch (legacyError: unknown) {
      if (!(legacyError instanceof Error) || !isMissingColumn(legacyError.cause)) throw legacyError;
      raw = await loadUploadsLegacy(db, agentId);
    }
  }
  const uploads: UploadMeta[] = [];
  for (const row of raw) {
    const kind = parseReportKind(row.report_kind);
    if (kind === null) continue;
    uploads.push({
      id: row.id,
      carrier: row.carrier,
      report_kind: kind,
      source_report: row.source_report,
      uploaded_at: row.uploaded_at,
      source_as_of: row.source_as_of,
    });
  }
  return selectUploadScope(uploads, mexicoToday());
}

/** Optional policy-number filter (drawer): matches by policy number key, in memory. */
function matcher(policyNumbers: readonly string[] | undefined): (number: string) => boolean {
  if (policyNumbers === undefined) return () => true;
  const keys = new Set(policyNumbers.map(policyNumberKey));
  return (number) => keys.has(policyNumberKey(number));
}

export interface ObservationScope {
  readonly agentId: string;
  readonly uploadIds: readonly string[];
  /** Drawer: only these policies (matched by policy number key). */
  readonly policyNumbers?: readonly string[] | undefined;
}

export async function fetchReceipts(
  db: AdminDb,
  scope: ObservationScope,
  cutoffByUpload?: ReadonlyMap<string, string>,
): Promise<QueueReceiptRow[]> {
  const { agentId, uploadIds, policyNumbers } = scope;
  const wanted = matcher(policyNumbers);
  const rows: QueueReceiptRow[] = [];
  for (const ids of chunk(uploadIds)) {
    const raw = await allRows(
      (from, to) =>
        db
          .from('carrier_receipt_observations')
          .select(
            'upload_id, carrier, report_kind, policy_number, external_folio, line, client_name, amount_centavos, currency, period_start, period_end, channel, carrier_status, raw_carrier_status, paid_on, cancelled_on, is_additional_contribution, observed_at, extra',
          )
          .eq('agent_id', agentId)
          .in('upload_id', ids)
          .order('observed_at', { ascending: true })
          .order('id', { ascending: true })
          .range(from, to),
      'carrier_receipt_observations',
    );
    for (const r of raw) {
      const kind = parseReceiptKind(r.report_kind);
      if (kind === null || !wanted(r.policy_number)) continue;
      const sourceAsOf = cutoffByUpload?.get(r.upload_id);
      const graceEnd = readGraceEnd(r.extra);
      rows.push({
        ...r,
        ...(sourceAsOf === undefined ? {} : { source_as_of: sourceAsOf }),
        ...(graceEnd === null ? {} : { grace_end: graceEnd }),
        report_kind: kind,
        channel: parseChannel(r.channel),
      });
    }
  }
  return rows;
}

export async function fetchRenewals(
  db: AdminDb,
  scope: ObservationScope,
  cutoffByUpload: ReadonlyMap<string, string>,
): Promise<QueueRenewalRow[]> {
  const { agentId, uploadIds, policyNumbers } = scope;
  const wanted = matcher(policyNumbers);
  const rows: QueueRenewalRow[] = [];
  for (const ids of chunk(uploadIds)) {
    const raw = await allRows(
      (from, to) =>
        db
          .from('carrier_renewal_observations')
          .select(
            'upload_id, carrier, policy_number, renewed_policy_number, line, client_name, vehicle_description, renewal_status, rejection_reason, start_on, end_on, payment_frequency, channel, previous_premium_centavos, new_premium_centavos, observed_at',
          )
          .eq('agent_id', agentId)
          .in('upload_id', ids)
          .order('observed_at', { ascending: true })
          .order('id', { ascending: true })
          .range(from, to),
      'carrier_renewal_observations',
    );
    for (const r of raw) {
      if (!wanted(r.policy_number)) continue;
      rows.push({
        ...r,
        source_as_of: cutoffByUpload.get(r.upload_id),
        renewal_status: parseRenewalStatus(r.renewal_status),
        channel: parseChannel(r.channel),
      });
    }
  }
  return rows;
}

/** Whole-policy cancellations (Quálitas). Empty when the table does not exist yet. */
export async function fetchPolicyCancellations(
  db: AdminDb,
  scope: ObservationScope,
): Promise<QueuePolicyCancellationRow[]> {
  const { agentId, uploadIds, policyNumbers } = scope;
  const wanted = matcher(policyNumbers);
  const rows: QueuePolicyCancellationRow[] = [];
  for (const ids of chunk(uploadIds)) {
    try {
      const raw = await allRows(
        (from, to) =>
          db
            .from('carrier_policy_observations')
            .select(
              'carrier, policy_number, client_name, cancelled_on, cause_code, cause_text, premium_centavos, currency, observed_at',
            )
            .eq('agent_id', agentId)
            .in('upload_id', ids)
            .order('id', { ascending: true })
            .range(from, to),
        'carrier_policy_observations',
      );
      rows.push(...raw.filter((r) => wanted(r.policy_number)));
    } catch (error: unknown) {
      if (error instanceof Error && isMissingRelation(error.cause)) return [];
      throw error;
    }
  }
  return rows;
}
