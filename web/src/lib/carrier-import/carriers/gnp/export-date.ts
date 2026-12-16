import { mexicoToday } from '../../../crm/carrier-calendar.ts';

/** GNP names its original Cobranza CSV exports with a UTC timestamp. */
export function gnpCsvExportDay(fileName: string | undefined): string | null {
  const match =
    /^ExportResult-(\d{4}-\d{2}-\d{2})T(\d{2})_(\d{2})_(\d{2}\.\d{3})Z(?: \(\d+\))?\.csv$/iu.exec(
      fileName ?? '',
    );
  if (match === null) return null;
  const [, day = '', hours = '', minutes = '', seconds = ''] = match;
  const timestamp = `${day}T${hours}:${minutes}:${seconds}Z`;
  const date = new Date(timestamp);
  if (
    day.startsWith('0000-') ||
    !Number.isFinite(date.getTime()) ||
    date.toISOString() !== timestamp
  ) {
    return null;
  }
  return mexicoToday(date);
}
