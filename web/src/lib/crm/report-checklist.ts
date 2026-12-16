import { isSnapshotReport, reportCutoff } from './carrier-report-date';
import { CARRIERS, findCarrierByName } from '@/lib/carrier-import/registry';
import type { ReportSpec } from '@/lib/carrier-import/spec';
import type { QueueUploadRow } from './attention-queue-types';
import { calendarDaysBetween, mexicoToday } from './carrier-status';

export interface ChecklistReport extends Pick<
  ReportSpec,
  'sourceReport' | 'title' | 'screen' | 'files'
> {
  readonly isDue: boolean;
}

export interface ReportChecklistGroup {
  readonly carrier: string;
  readonly label: string;
  readonly reports: readonly ChecklistReport[];
}

function lastUploadByReport(uploads: readonly QueueUploadRow[]): Map<ReportSpec, string> {
  const dates = new Map<ReportSpec, string>();
  for (const upload of uploads) {
    const carrier = findCarrierByName(upload.carrier);
    if (carrier === null) continue;
    // Older uploads have no source id. A kind only identifies a specific report when unique.
    const matches = carrier.reports.filter((report) =>
      upload.source_report == null
        ? report.kind === upload.report_kind
        : report.sourceReport === upload.source_report,
    );
    const [report] = matches;
    if (matches.length !== 1 || report === undefined) continue;
    const day = isSnapshotReport(upload.report_kind)
      ? reportCutoff(upload)
      : mexicoToday(new Date(upload.uploaded_at));
    if (day > (dates.get(report) ?? '')) dates.set(report, day);
  }
  return dates;
}

/** The weekly collection snapshots and monthly reports in the agent's download guide. */
export function reportChecklist(
  uploads: readonly QueueUploadRow[],
  today: string,
): ReportChecklistGroup[] {
  const dates = lastUploadByReport(uploads);
  return CARRIERS.flatMap(({ id, label, reports }) => {
    const checklist = reports
      .filter((report) => report.recommended)
      .map((report) => {
        const { sourceReport, title, screen, files, kind } = report;
        const last = dates.get(report);
        const isDue =
          last === undefined ||
          (kind === 'pending_receipts'
            ? calendarDaysBetween(last, today) >= 7
            : last.slice(0, 7) < today.slice(0, 7));
        return { sourceReport, title, screen, files, isDue };
      });
    return checklist.length === 0 ? [] : [{ carrier: id, label, reports: checklist }];
  });
}
