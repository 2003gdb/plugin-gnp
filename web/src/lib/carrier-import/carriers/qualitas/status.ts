// Quálitas code tables and the pending/overdue wording.
import { normalizeHeaderKey, parseCalendarDate } from '../../core/values.ts';

const PAYMENT_WORDS: Readonly<Record<string, string>> = {
  C: 'CONTADO',
  A: 'ANUAL',
  S: 'SEMESTRAL',
  T: 'TRIMESTRAL',
  M: 'MENSUAL',
};

const COVERAGE_WORDS: Readonly<Record<string, string>> = {
  '01': 'AMPLIA',
  '02': 'PLUS',
  '03': 'LIMITADA',
  '04': 'PREMIUM',
};

/** `C`/`M`/`T` codes and `CONTADO`/`MENSUAL` words as one uppercase word; `null` when empty. */
export function paymentFrequency(raw: string): string | null {
  const key = normalizeHeaderKey(raw);
  if (key === '') return null;
  return PAYMENT_WORDS[key] ?? key;
}

/** Coverage code `01`..`04` as its name; unknown codes are kept as written. */
export function coverageName(raw: string): string {
  const code = raw.trim();
  return COVERAGE_WORDS[code] ?? code;
}

/** Today in Mexico City as `YYYY-MM-DD` (what the agent sees on the calendar). */
export function mexicoToday(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Mexico_City' });
}

/**
 * Wording for a receipt in `Pólizas por cobrar`, in the same words GNP uses so the CRM reads it
 * the same way: before its due date `PENDIENTE`, after it (grace period or past it)
 * `PENDIENTE EXIGIBLE`. Quálitas has no bank-rejection report, so it never says `RECHAZADO`.
 */
export function pendingStatusText(dueDate: string, today: string): string {
  return today > dueDate ? 'PENDIENTE EXIGIBLE' : 'PENDIENTE';
}

/**
 * The file's own as-of day: the footer `FECHA DE GENERACIÓN: DD/MM/YYYY`. The preamble's
 * `HASTA EL <date>` is the end of a forward window (about a month ahead), so it is not used.
 */
export function readQualitasAsOf(grid: readonly (readonly string[])[]): string | null {
  for (const row of grid) {
    const at = row.findIndex((cell) => normalizeHeaderKey(cell).startsWith('FECHA DE GENERACION'));
    if (at === -1) continue;
    for (const cell of row.slice(at + 1)) {
      const parsed = parseCalendarDate(cell);
      if (parsed.ok) return parsed.value;
    }
  }
  return null;
}
