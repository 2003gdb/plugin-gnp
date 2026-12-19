import 'server-only';

// The agent's active carrier observations (receipts, renewals, cancellations), kept in memory between
// requests. They change only when a report is uploaded or rolled back, and each upload writes its
// observations in one transaction, so the list of active uploads (one small read) proves a kept copy
// is still exact. The clients list, the "Por atender" queue and the opportunities all share it.
import {
  fetchPolicyCancellations,
  fetchReceipts,
  fetchRenewals,
  fetchUploadScope,
  type AdminDb,
} from './attention-observations-data';
import type {
  QueuePolicyCancellationRow,
  QueueReceiptRow,
  QueueRenewalRow,
} from './attention-queue-types';
import type { UploadScope } from './attention-upload-scope';
import { mexicoToday } from './carrier-status';

export interface ActiveObservations {
  readonly scope: UploadScope;
  readonly receipts: readonly QueueReceiptRow[];
  /** Pending receipts of older snapshots: only to see which receipts left the report. */
  readonly previousPending: readonly QueueReceiptRow[];
  readonly renewals: readonly QueueRenewalRow[];
  readonly cancellations: readonly QueuePolicyCancellationRow[];
}

/** Agents kept at once; the oldest goes first. */
const MAX_AGENTS = 50;
const kept = new Map<
  string,
  { readonly key: string; readonly value: Promise<ActiveObservations> }
>();

/** Everything the observations depend on: the active uploads, their cutoffs and the day. */
function scopeKey(scope: UploadScope, today: string): string {
  return JSON.stringify([
    today,
    scope.receiptUploadIds,
    [...scope.receiptCutoffByUpload],
    scope.renewalUploadIds,
    [...scope.renewalCutoffByUpload],
    scope.cancellationUploadIds,
    scope.supersededPendingUploadIds,
  ]);
}

async function readObservations(
  db: AdminDb,
  agentId: string,
  scope: UploadScope,
): Promise<ActiveObservations> {
  const [receipts, previousPending, renewals, cancellations] = await Promise.all([
    fetchReceipts(db, { agentId, uploadIds: scope.receiptUploadIds }, scope.receiptCutoffByUpload),
    fetchReceipts(db, { agentId, uploadIds: scope.supersededPendingUploadIds }),
    fetchRenewals(db, { agentId, uploadIds: scope.renewalUploadIds }, scope.renewalCutoffByUpload),
    fetchPolicyCancellations(db, { agentId, uploadIds: scope.cancellationUploadIds }),
  ]);
  return { scope, receipts, previousPending, renewals, cancellations };
}

/** The agent's active observations, or null when carrier tracking is not installed. */
export async function loadActiveObservations(
  db: AdminDb,
  agentId: string,
): Promise<ActiveObservations | null> {
  const scope = await fetchUploadScope(db, agentId);
  if (scope === null) return null;
  const key = scopeKey(scope, mexicoToday());
  const hit = kept.get(agentId);
  if (hit?.key === key) return hit.value;
  const value = readObservations(db, agentId, scope);
  kept.delete(agentId);
  kept.set(agentId, { key, value });
  const oldest = kept.keys().next();
  if (kept.size > MAX_AGENTS && oldest.done !== true) kept.delete(oldest.value);
  // A failed read is not kept: the next request tries again.
  value.catch(() => {
    if (kept.get(agentId)?.value === value) kept.delete(agentId);
  });
  return value;
}
