// Mexico City calendar helpers on `YYYY-MM-DD` strings. Pure, browser-safe.

export const MEXICO_TIME_ZONE = 'America/Mexico_City';

const MS_PER_DAY = 86_400_000;

const mexicoCalendar = new Intl.DateTimeFormat('sv-SE', { timeZone: MEXICO_TIME_ZONE });

/** Current calendar date (`YYYY-MM-DD`) in `America/Mexico_City`. */
export function mexicoToday(now: Date = new Date()): string {
  return mexicoCalendar.format(now);
}

/** Exact signed calendar day difference (`endIso - startIso`) on `YYYY-MM-DD` strings. */
export function calendarDaysBetween(startIso: string, endIso: string): number {
  const start = Date.parse(`${startIso}T00:00:00Z`);
  const end = Date.parse(`${endIso}T00:00:00Z`);
  return Math.round((end - start) / MS_PER_DAY);
}

/** Adds signed calendar days to a `YYYY-MM-DD` string and returns `YYYY-MM-DD`. */
export function addCalendarDays(isoDate: string, days: number): string {
  const date = new Date(`${isoDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
