// Which carrier uploads the attention queue has to read (pure; the loader does the I/O).
//  - Snapshot reports (pending receipts, renewals) say "this is everything open right now", so only the
//    latest upload per (carrier, report kind, source report) counts. Older ones are superseded.
//  - Event reports (paid / cancelled receipts, policy cancellations) are history: read a date window.
//    120 days covers a missed month of uploads and keeps every "paid after the last pending" proof,
//    because a payment only matters if it is newer than the latest pending snapshot.
import type { CarrierReportKind } from '@/lib/carrier-import/types';
import type { QueueUploadRow } from './attention-queue-types';
import { addCalendarDays } from './carrier-status';

export const EVENT_WINDOW_DAYS = 120;

export interface UploadMeta {
  readonly id: string;
  readonly carrier: string;
  readonly report_kind: CarrierReportKind;
  readonly source_report: string | null;
  readonly uploaded_at: string;
  readonly rolled_back_at?: string | null | undefined;
}

export interface UploadScope {
  readonly receiptUploadIds: readonly string[];
  readonly renewalUploadIds: readonly string[];
  readonly cancellationUploadIds: readonly string[];
  /** Every active upload, for the "última carga" freshness. */
  readonly rows: readonly QueueUploadRow[];
}

function isSnapshotKind(kind: CarrierReportKind): boolean {
  return kind === 'pending_receipts' || kind === 'renewals';
}

export function selectUploadScope(
  uploads: readonly UploadMeta[],
  today: string,
  windowDays: number = EVENT_WINDOW_DAYS,
): UploadScope {
  const cutoff = `${addCalendarDays(today, -windowDays)}T00:00:00Z`;
  const active = uploads.filter((u) => u.rolled_back_at == null);
  const latest = new Map<string, UploadMeta>();
  for (const u of active) {
    if (!isSnapshotKind(u.report_kind)) continue;
    const key = `${u.carrier}|${u.report_kind}|${u.source_report ?? ''}`;
    const prev = latest.get(key);
    if (prev === undefined || u.uploaded_at > prev.uploaded_at) latest.set(key, u);
  }
  // Uploads saved before reports were tagged have no source report. They are the same report as a
  // later tagged one of the same carrier and kind, so the tagged one replaces them.
  for (const [key, legacy] of latest) {
    if (legacy.source_report !== null) continue;
    const replaced = [...latest.values()].some(
      (u) =>
        u.source_report !== null &&
        u.carrier === legacy.carrier &&
        u.report_kind === legacy.report_kind &&
        u.uploaded_at > legacy.uploaded_at,
    );
    if (replaced) latest.delete(key);
  }
  const receiptUploadIds: string[] = [];
  const renewalUploadIds: string[] = [];
  const cancellationUploadIds: string[] = [];
  const chosen = [
    ...latest.values(),
    ...active.filter((u) => !isSnapshotKind(u.report_kind) && u.uploaded_at >= cutoff),
  ];
  for (const u of chosen) {
    // Issued-policy reports only feed the portfolio; the queue reads nothing from them.
    if (u.report_kind === 'issued_policies') continue;
    if (u.report_kind === 'renewals') renewalUploadIds.push(u.id);
    else if (u.report_kind === 'policy_cancellations') cancellationUploadIds.push(u.id);
    else receiptUploadIds.push(u.id);
  }
  return {
    receiptUploadIds,
    renewalUploadIds,
    cancellationUploadIds,
    rows: active.map((u) => ({
      carrier: u.carrier,
      report_kind: u.report_kind,
      uploaded_at: u.uploaded_at,
    })),
  };
}
