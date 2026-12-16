import 'server-only';

// Every receipt the insurer reports as paid, from all of the agent's paid-receipt uploads that were not
// rolled back. Finanzas needs the whole history, not only the attention queue's recent window.
import { createAdminClient } from '@/lib/supabase/admin';
import { logger } from '@/platform/logger';
import type { PaidReceipt } from './collected';
import { deduplicatePaidReceipts, type PaidReceiptObservationRow } from './paid-dedupe';

const PAGE = 1000;
const ID_CHUNK = 100;

type Db = ReturnType<typeof createAdminClient>;

function fail(what: string, cause: unknown): never {
  logger.error('finance_paid_read_failed', { what });
  throw new Error('No se pudieron cargar tus cobros.', { cause });
}

async function paidUploadIds(db: Db, agentId: string): Promise<string[]> {
  const { data, error } = await db
    .from('carrier_uploads')
    .select('id')
    .eq('agent_id', agentId)
    .eq('report_kind', 'paid_receipts')
    .is('rolled_back_at', null);
  if (error !== null) fail('carrier_uploads', error);
  return data.map((row) => row.id);
}

async function rowsOf(
  db: Db,
  agentId: string,
  uploadIds: readonly string[],
): Promise<PaidReceiptObservationRow[]> {
  const rows: PaidReceiptObservationRow[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await db
      .from('carrier_receipt_observations')
      .select('id, carrier, policy_number, external_folio, period_start, paid_on, observed_at, extra')
      .eq('agent_id', agentId)
      .in('upload_id', [...uploadIds])
      .not('paid_on', 'is', null)
      .order('observed_at', { ascending: true })
      .order('id', { ascending: true })
      .range(from, from + PAGE - 1);
    if (error !== null) fail('carrier_receipt_observations', error);
    rows.push(...data);
    if (data.length < PAGE) return rows;
  }
}

/** One entry per receipt: a later report repeats the payments an earlier one already had. */
export async function loadPaidReceipts(agentId: string): Promise<PaidReceipt[]> {
  const db = createAdminClient();
  const ids = await paidUploadIds(db, agentId);
  const raw: PaidReceiptObservationRow[] = [];
  for (let i = 0; i < ids.length; i += ID_CHUNK) {
    raw.push(...(await rowsOf(db, agentId, ids.slice(i, i + ID_CHUNK))));
  }
  const { receipts, conflicts } = deduplicatePaidReceipts(raw);
  if (conflicts.length > 0) {
    logger.warn('finance_paid_date_conflict', { agent: agentId, count: conflicts.length });
  }
  return [...receipts];
}
