// Display helpers shared by CRM pages. Agents work in Mexico, so dates use Mexico City time.

const TIME_ZONE = 'America/Mexico_City';

/** Picks the first non-empty phone string among WhatsApp ID and saved contact phone. */
export function contactPhone(contact: {
  readonly wa_id: string | null;
  readonly phone?: string | null | undefined;
}): string | null {
  const wa = contact.wa_id?.trim() ?? '';
  if (wa !== '') return wa;
  const phone = contact.phone?.trim() ?? '';
  return phone !== '' ? phone : null;
}

/** "5215512345678", "525512345678", or "+525512345678" -> "+52 55 1234 5678". Non-numeric ids stay unchanged. */
export function formatPhone(value: string | null | undefined): string {
  const trimmed = value?.trim() ?? '';
  if (trimmed === '') return 'Sin teléfono';
  const local = /^\+?521?(\d{10})$/.exec(trimmed)?.[1];
  if (local !== undefined) return `+52 ${local.slice(0, 2)} ${local.slice(2, 6)} ${local.slice(6)}`;
  return /^\d+$/.test(trimmed) ? `+${trimmed}` : trimmed;
}

function dayKey(date: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE }).format(date); // YYYY-MM-DD
}

function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);
}

/** Days from today in Mexico City to a calendar date ("2026-12-15"): 0 today, negative when past. */
export function daysUntil(day: string, now = new Date()): number {
  return daysBetween(dayKey(now), day);
}

/** Short date for lists: "10:42", "Ayer", "lun", or "12 oct". */
export function formatShortDate(iso: string, now = new Date()): string {
  const date = new Date(iso);
  const diff = daysBetween(dayKey(date), dayKey(now));
  if (diff <= 0) {
    return new Intl.DateTimeFormat('es-MX', {
      timeZone: TIME_ZONE,
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  }
  if (diff === 1) return 'Ayer';
  if (diff < 7)
    return new Intl.DateTimeFormat('es-MX', { timeZone: TIME_ZONE, weekday: 'short' }).format(date);
  return new Intl.DateTimeFormat('es-MX', {
    timeZone: TIME_ZONE,
    day: 'numeric',
    month: 'short',
  }).format(date);
}

/** A calendar date with no time ("2026-12-01") -> "1 dic 2026". Read as is, never shifted by time zone. */
export function formatDay(day: string): string {
  const [year, month, date] = day.split('-').map(Number);
  if (year === undefined || month === undefined || date === undefined) return day;
  return new Intl.DateTimeFormat('es-MX', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(Date.UTC(year, month - 1, date)));
}
