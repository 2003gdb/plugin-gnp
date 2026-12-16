// "Última carga": freshness of the carrier uploads, overall and per insurer.
import type { QueueUploadRow, UploadFreshness, CarrierFreshness } from './attention-queue-types';
import { carrierLabel } from './attention-format';
import { insurerKey } from './carrier-keys';
import { calendarDaysBetween, mexicoToday } from './carrier-status';
import type { CarrierReportKind } from '@/lib/carrier-import/types';
import { reportChecklist } from './report-checklist';

const STALE_UPLOAD_DAYS = 7;

function daysSince(iso: string, today: string): number {
  return Math.max(0, calendarDaysBetween(mexicoToday(new Date(iso)), today));
}

export function computeFreshness(
  uploads: readonly QueueUploadRow[],
  today: string,
): UploadFreshness {
  const byKind: Partial<Record<CarrierReportKind, string>> = {};
  const lastByCarrier = new Map<string, { carrier: string; at: string }>();
  let lastUploadAt: string | null = null;
  for (const u of uploads) {
    const existing = byKind[u.report_kind];
    if (existing === undefined || u.uploaded_at > existing) byKind[u.report_kind] = u.uploaded_at;
    if (lastUploadAt === null || u.uploaded_at > lastUploadAt) lastUploadAt = u.uploaded_at;
    const key = insurerKey(u.carrier);
    const prev = lastByCarrier.get(key);
    if (prev === undefined || u.uploaded_at > prev.at) {
      lastByCarrier.set(key, { carrier: u.carrier, at: u.uploaded_at });
    }
  }
  const byCarrier: CarrierFreshness[] = [...lastByCarrier.values()]
    .map(({ carrier, at }) => {
      const days = daysSince(at, today);
      return {
        carrier,
        label: carrierLabel(carrier),
        lastUploadAt: at,
        daysSinceLastUpload: days,
        isStale: days > STALE_UPLOAD_DAYS,
      };
    })
    .sort((a, b) => b.lastUploadAt.localeCompare(a.lastUploadAt));
  const daysSinceLastUpload = lastUploadAt === null ? null : daysSince(lastUploadAt, today);
  return {
    lastUploadAt,
    byCarrier,
    uploadsByKind: byKind,
    daysSinceLastUpload,
    isStale: daysSinceLastUpload !== null && daysSinceLastUpload > STALE_UPLOAD_DAYS,
    hasAnyUpload: lastUploadAt !== null,
    reportChecklist: reportChecklist(uploads, today),
  };
}
