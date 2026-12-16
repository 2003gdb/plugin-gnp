// Pure payment grace-period helpers for unpaid overdue receipts (GNP, Quálitas and future carriers).
// Rule: use the insurer's exact grace end date when reported (Quálitas `VENCIMIENTO`, stored in
// `extra.grace_end`), and fall back to 30 calendar days from `period_start` (Art. 40 LSCS / GNP).
import { addCalendarDays, calendarDaysBetween } from './carrier-calendar';

/** Default grace period when a carrier report does not provide an explicit grace end date (Art. 40 LSCS). */
export const DEFAULT_GRACE_PERIOD_DAYS = 30;

export const REJECTED_PAYMENT_TAG = 'Cobro Rechazado';

/** Grace state for an overdue unpaid receipt. */
export type PaymentGraceState = 'in_grace' | 'grace_expired';

export type ReceiptGracePhase = 'unknown' | 'upcoming' | PaymentGraceState;

export interface ReceiptGraceInfo {
  readonly phase: ReceiptGracePhase;
  /** Signed days from `today` to `period_start` (negative = overdue). */
  readonly daysUntilDue: number | null;
  /** Positive days past `period_start`, when overdue. */
  readonly daysOverdue: number | null;
  /** Calendar date when the grace period ends (`YYYY-MM-DD`), or null if `period_start` is missing. */
  readonly graceEnd: string | null;
  /** Remaining days until `graceEnd` (0 = last day of grace), only when `phase === 'in_grace'`. */
  readonly daysLeftInGrace: number | null;
  /** Days elapsed after `graceEnd`, only when `phase === 'grace_expired'`. */
  readonly daysPastGrace: number | null;
  /** True when the carrier explicitly reported 0 grace days (e.g. Quálitas subsequent receipts). */
  readonly hasZeroGrace: boolean;
}

const ISO_DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Reads a validated `YYYY-MM-DD` `grace_end` from `carrier_receipt_observations.extra`. */
export function readGraceEnd(extra: unknown): string | null {
  if (typeof extra !== 'object' || extra === null || Array.isArray(extra)) return null;
  const raw: unknown = Reflect.get(extra, 'grace_end');
  return typeof raw === 'string' && ISO_DAY_RE.test(raw) ? raw : null;
}

/** Resolves the effective grace end date: carrier's `grace_end` when present, else `period_start + 30d`. */
export function resolveReceiptGraceEnd(receipt: {
  readonly period_start: string | null;
  readonly grace_end?: string | null | undefined;
}): string | null {
  if (receipt.period_start === null) return null;
  if (
    typeof receipt.grace_end === 'string' &&
    ISO_DAY_RE.test(receipt.grace_end) &&
    receipt.grace_end >= receipt.period_start
  ) {
    return receipt.grace_end;
  }
  return addCalendarDays(receipt.period_start, DEFAULT_GRACE_PERIOD_DAYS);
}

/** Evaluates whether a pending receipt is upcoming, overdue inside its grace period, or past grace. */
export function evaluateReceiptGrace(
  receipt: {
    readonly period_start: string | null;
    readonly grace_end?: string | null | undefined;
  },
  today: string,
): ReceiptGraceInfo {
  if (receipt.period_start === null) {
    return {
      phase: 'unknown',
      daysUntilDue: null,
      daysOverdue: null,
      graceEnd: null,
      daysLeftInGrace: null,
      daysPastGrace: null,
      hasZeroGrace: false,
    };
  }
  const daysUntilDue = calendarDaysBetween(today, receipt.period_start);
  const graceEnd = resolveReceiptGraceEnd(receipt);
  const hasZeroGrace = graceEnd !== null && graceEnd === receipt.period_start;

  if (daysUntilDue >= 0 || graceEnd === null) {
    return {
      phase: 'upcoming',
      daysUntilDue,
      daysOverdue: null,
      graceEnd,
      daysLeftInGrace: null,
      daysPastGrace: null,
      hasZeroGrace,
    };
  }

  const daysOverdue = Math.abs(daysUntilDue);
  const daysToGraceEnd = calendarDaysBetween(today, graceEnd);
  if (daysToGraceEnd >= 0) {
    return {
      phase: 'in_grace',
      daysUntilDue,
      daysOverdue,
      graceEnd,
      daysLeftInGrace: daysToGraceEnd,
      daysPastGrace: null,
      hasZeroGrace,
    };
  }

  return {
    phase: 'grace_expired',
    daysUntilDue,
    daysOverdue,
    graceEnd,
    daysLeftInGrace: null,
    daysPastGrace: Math.abs(daysToGraceEnd),
    hasZeroGrace,
  };
}

/** Short Spanish tag for an agent-collection receipt across Por atender, Pólizas and the client drawer. */
export function formatCollectionGraceTag(grace: ReceiptGraceInfo): string {
  if (grace.phase === 'in_grace') {
    return grace.daysLeftInGrace === 0
      ? 'Vencido · cancela hoy'
      : `Vencido · cancela en ${String(grace.daysLeftInGrace ?? 0)}d`;
  }
  if (grace.phase === 'grace_expired') {
    return grace.daysOverdue !== null ? `Sin cobertura · ${String(grace.daysOverdue)}d` : 'Sin cobertura';
  }
  const days = grace.daysUntilDue ?? 0;
  if (days === 0) return 'Vence hoy';
  if (days === 1) return 'Pago mañana';
  return `Pago en ${String(days)}d`;
}

/** Short Spanish tag for a rejected bank-debit receipt across Por atender, Pólizas and the client drawer. */
export function formatRejectionGraceTag(grace: ReceiptGraceInfo): string {
  if (grace.phase === 'in_grace') {
    return grace.daysLeftInGrace === 0
      ? `${REJECTED_PAYMENT_TAG} · cancela hoy`
      : `${REJECTED_PAYMENT_TAG} · cancela en ${String(grace.daysLeftInGrace ?? 0)}d`;
  }
  if (grace.phase === 'grace_expired') {
    return `${REJECTED_PAYMENT_TAG} · sin cobertura`;
  }
  return REJECTED_PAYMENT_TAG;
}

/** True when a reason label represents an overdue receipt still inside its grace period. */
export function isGraceReasonLabel(reason: string | null | undefined): boolean {
  if (reason === null || reason === undefined) return false;
  return reason.includes('· cancela en ') || reason.endsWith('· cancela hoy');
}

/** True when a reason label represents an overdue receipt whose grace period has already ended. */
export function isGraceExpiredReasonLabel(reason: string | null | undefined): boolean {
  if (reason === null || reason === undefined) return false;
  return reason.startsWith('Sin cobertura') || reason.endsWith('sin cobertura');
}

function formatDayMonthEs(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString('es-MX', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'short',
  });
}

function pluralDays(n: number): string {
  return n === 1 ? '1 día' : `${String(n)} días`;
}

function graceLead(kind: 'cobranza' | 'rechazo', daysUntil: number | null): string {
  const overdue = daysUntil !== null && daysUntil < 0 ? Math.abs(daysUntil) : null;
  if (kind === 'rechazo') {
    return overdue !== null
      ? `Cobro domiciliado rechazado hace ${pluralDays(overdue)}.`
      : 'La aseguradora reportó un cobro domiciliado rechazado.';
  }
  return overdue !== null ? `Recibo vencido hace ${pluralDays(overdue)}.` : 'Recibo pendiente vencido.';
}

function inGraceSuffix(graceDaysLeft: number | null, endLabel: string | null): string {
  if (graceDaysLeft === 0) {
    const endPart = endLabel === null ? '' : ` (${endLabel} a las 12:00)`;
    return `Si no paga hoy${endPart}, la póliza se cancela por falta de pago; todavía sigue vigente.`;
  }
  const endPart = endLabel === null ? '' : ` hasta el ${endLabel}`;
  const leftText = graceDaysLeft === null ? 'aún dentro del plazo' : `cancela en ${pluralDays(graceDaysLeft)}`;
  return `La póliza sigue vigente${endPart} (${leftText} si no se registra el pago).`;
}

function expiredGraceSuffix(endLabel: string | null, hasZeroGrace: boolean | undefined): string {
  if (hasZeroGrace === true) {
    const endPart = endLabel === null ? '' : ` (venció el ${endLabel})`;
    return `Este recibo no tiene plazo adicional${endPart}; la póliza ya quedó sin cobertura por falta de pago.`;
  }
  const endPart = endLabel === null ? '' : ` el ${endLabel}`;
  return `El plazo límite terminó${endPart}; la póliza ya quedó sin cobertura y puede cancelarse por falta de pago.`;
}

/** Human-readable Spanish hover explanation for grace-period and lapsed unpaid receipts. */
export function formatReceiptGraceInfo(input: {
  readonly kind: 'cobranza' | 'rechazo';
  readonly graceState: PaymentGraceState;
  readonly daysUntil: number | null;
  readonly graceDaysLeft: number | null;
  readonly graceEnd: string | null;
  readonly hasZeroGrace?: boolean | undefined;
}): string {
  const lead = graceLead(input.kind, input.daysUntil);
  const endLabel = input.graceEnd === null ? null : formatDayMonthEs(input.graceEnd);
  const tail =
    input.graceState === 'in_grace'
      ? inGraceSuffix(input.graceDaysLeft, endLabel)
      : expiredGraceSuffix(endLabel, input.hasZeroGrace);
  return `${lead} ${tail}`;
}
