// Which carrier uploads the attention queue has to read (pure; the loader does the I/O).
//  - Snapshot reports (pending receipts, renewals) say "this is everything open right now", so only the
//    latest upload per (carrier, report kind, source report) counts. Older ones are superseded.
//  - Event reports (paid / cancelled receipts, policy cancellations) are history: read a date window.
//    120 days covers a missed month of uploads and keeps every "paid after the last pending" proof,
//    because a payment only matters if it is newer than the latest pending snapshot.
import type { CarrierReportKind } from '@/lib/carrier-import/types';
import type { QueueUploadRow } from './attention-queue-types';
import { isSnapshotReport, reportCutoff } from './carrier-report-date';
import { addCalendarDays } from './carrier-status';

export const EVENT_WINDOW_DAYS = 120;

export interface UploadMeta {
  readonly id: string;
  readonly carrier: string;
  readonly report_kind: CarrierReportKind;
  readonly source_report: string | null;
  readonly uploaded_at: string;
  readonly source_as_of?: string | null | undefined;
  readonly rolled_back_at?: string | null | undefined;
}

export interface UploadScope {
  readonly receiptUploadIds: readonly string[];
  readonly receiptCutoffByUpload: ReadonlyMap<string, string>;
  readonly renewalUploadIds: readonly string[];
  readonly renewalCutoffByUpload: ReadonlyMap<string, string>;
  readonly cancellationUploadIds: readonly string[];
  /** Older pending snapshots in the window: read only to see which receipts left the report. */
  readonly supersededPendingUploadIds: readonly string[];
  /** Every active upload, for the "última carga" freshness. */
  readonly rows: readonly QueueUploadRow[];
}

function isNewerSnapshot(candidate: UploadMeta, current: UploadMeta): boolean {
  const candidateDay = reportCutoff(candidate);
  const currentDay = reportCutoff(current);
  return candidateDay === currentDay
    ? candidate.uploaded_at > current.uploaded_at
    : candidateDay > currentDay;
}

/** Pending snapshots inside the window that are not the chosen one for their report. */
function supersededPending(
  active: readonly UploadMeta[],
  chosen: ReadonlySet<UploadMeta>,
  cutoff: string,
): string[] {
  return active
    .filter(
      (u) => u.report_kind === 'pending_receipts' && u.uploaded_at >= cutoff && !chosen.has(u),
    )
    .map((u) => u.id);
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
    if (!isSnapshotReport(u.report_kind)) continue;
    const key = `${u.carrier}|${u.report_kind}|${u.source_report ?? ''}`;
    const prev = latest.get(key);
    if (prev === undefined || isNewerSnapshot(u, prev)) latest.set(key, u);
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
        isNewerSnapshot(u, legacy),
    );
    if (replaced) latest.delete(key);
  }
  const supersededPendingUploadIds = supersededPending(active, new Set(latest.values()), cutoff);
  const receiptUploadIds: string[] = [];
  const receiptCutoffByUpload = new Map<string, string>();
  const renewalUploadIds: string[] = [];
  const renewalCutoffByUpload = new Map<string, string>();
  const cancellationUploadIds: string[] = [];
  const chosen = [
    ...latest.values(),
    ...active.filter((u) => !isSnapshotReport(u.report_kind) && u.uploaded_at >= cutoff),
  ];
  for (const u of chosen) {
    // Issued-policy reports only feed the portfolio; the queue reads nothing from them.
    if (u.report_kind === 'issued_policies') continue;
    if (u.report_kind === 'renewals') {
      renewalUploadIds.push(u.id);
      renewalCutoffByUpload.set(u.id, reportCutoff(u));
    } else if (u.report_kind === 'policy_cancellations') cancellationUploadIds.push(u.id);
    else {
      receiptUploadIds.push(u.id);
      if (u.report_kind === 'pending_receipts') receiptCutoffByUpload.set(u.id, reportCutoff(u));
    }
  }
  return {
    receiptUploadIds,
    receiptCutoffByUpload,
    renewalUploadIds,
    renewalCutoffByUpload,
    cancellationUploadIds,
    supersededPendingUploadIds,
    rows: active.map((u) => ({
      carrier: u.carrier,
      report_kind: u.report_kind,
      uploaded_at: u.uploaded_at,
      source_as_of: u.source_as_of,
      source_report: u.source_report,
    })),
  };
}
