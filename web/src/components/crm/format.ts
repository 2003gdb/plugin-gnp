// Display helpers shared by CRM pages. Agents work in Mexico, so dates use Mexico City time.
import { STAGES, type Stage } from '@/types';

const TIME_ZONE = 'America/Mexico_City';

/** Labels for fields the bot collects, in display order. Unknown keys are shown as-is. */
export const DATA_FIELDS: { key: string; label: string; inputMode?: 'numeric' }[] = [
  { key: 'nombre', label: 'Nombre' },
  { key: 'marca', label: 'Marca' },
  { key: 'modelo', label: 'Modelo' },
  { key: 'anio', label: 'Año', inputMode: 'numeric' },
  { key: 'codigo_postal', label: 'Código postal', inputMode: 'numeric' },
];

export function stageLabel(stage: Stage): string {
  return STAGES.find((s) => s.value === stage)?.label ?? stage;
}

/** "5215512345678" or "525512345678" -> "+52 55 1234 5678". Non numeric ids are returned unchanged. */
export function formatPhone(waId: string | null): string {
  if (waId === null) return 'Sin teléfono';
  if (waId.startsWith('sim-')) return 'Chat de prueba';
  const local = /^521?(\d{10})$/.exec(waId)?.[1];
  if (local !== undefined) return `+52 ${local.slice(0, 2)} ${local.slice(2, 6)} ${local.slice(6)}`;
  return /^\d+$/.test(waId) ? `+${waId}` : waId;
}

function dayKey(date: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE }).format(date); // YYYY-MM-DD
}

function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);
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

/** Date and time for message bubbles: "12 oct, 10:42". */
export function formatMessageTime(iso: string): string {
  return new Intl.DateTimeFormat('es-MX', {
    timeZone: TIME_ZONE,
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso));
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
