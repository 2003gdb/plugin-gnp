import type { CarrierReportKind, ParsedCarrierFileResult } from '@/lib/carrier-import/types';
import { mexicoToday } from './carrier-calendar';

export function isSnapshotReport(
  kind: CarrierReportKind | null,
): kind is 'pending_receipts' | 'renewals' {
  return kind === 'pending_receipts' || kind === 'renewals';
}

export function reportCutoff(upload: {
  readonly source_as_of?: string | null | undefined;
  readonly uploaded_at: string;
}): string {
  return upload.source_as_of ?? mexicoToday(new Date(upload.uploaded_at));
}

const REPORT_ISSUES: Readonly<Record<string, string>> = {
  report_date_older:
    'Este reporte es anterior al que ya está vigente. Agrega una descarga más reciente.',
  report_date_required:
    'No pudimos verificar qué tan reciente es el reporte. Descárgalo de nuevo y agrega el archivo original sin renombrarlo.',
  report_date_future: 'La fecha de corte del reporte no puede ser futura.',
  snapshot_rows_invalid:
    'El reporte tiene filas con errores. Descárgalo completo antes de actualizar la cartera.',
  invalid_report_dates:
    'Hay pagos o cancelaciones con fecha futura, o vigencias con las fechas invertidas. Revisa el archivo.',
};

export function reportIssueMessage(code: string): string | undefined {
  return Object.hasOwn(REPORT_ISSUES, code) ? REPORT_ISSUES[code] : undefined;
}

/** Reject a damaged snapshot instead of treating unreadable rows as removed from the report. */
export function reportContentIssue(parsed: ParsedCarrierFileResult, today: string): string | null {
  if (isSnapshotReport(parsed.reportKind) && parsed.rowErrors.length > 0) {
    return 'snapshot_rows_invalid';
  }
  const isFuture = (day: string | null): boolean => day !== null && day > today;
  const reversed = (start: string | null, end: string | null): boolean =>
    start !== null && end !== null && start > end;
  if (
    parsed.receipts.some(
      (r) =>
        isFuture(r.paymentDate) ||
        isFuture(r.cancellationDate) ||
        reversed(r.periodStart, r.periodEnd),
    ) ||
    parsed.renewals.some((r) => reversed(r.coverageStartDate, r.coverageEndDate)) ||
    parsed.policyCancellations.some((r) => isFuture(r.cancelledOn))
  ) {
    return 'invalid_report_dates';
  }
  return null;
}
