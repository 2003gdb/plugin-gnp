// When each policy pays the agent (owner, 2026-12-13). Commission follows the receipts the client
// pays: an annual policy pays it all at once, a monthly one 1/12 each month. After the policy's end
// the next term is projected as "si renuevan". Pure and deterministic; dates are 'YYYY-MM-DD'.
import { DEFAULT_COMMISSION_RATE, DEPOSIT_DELAY_MONTHS } from './assumptions';

export interface FinancePolicy {
  readonly id: string;
  readonly insurer: string;
  readonly policyNumber: string | null;
  readonly line: string | null;
  readonly paymentFrequency: string | null;
  readonly startOn: string | null;
  readonly endOn: string | null;
  readonly cancelled: boolean;
  readonly cancelDate: string | null;
  /** Why it was cancelled (policies.cancel_cause), or null when nobody said. */
  readonly cancelCause: string | null;
  readonly netPremium: number | null;
  readonly commission: number | null;
  /** True when a newer policy already carries the next term (no projection for this one). */
  readonly renewed: boolean;
  readonly contactId: string | null;
  readonly clientName: string;
}

export interface ScheduledReceipt {
  readonly policy: FinancePolicy;
  /** 'YYYY-MM' the commission lands in. */
  readonly month: string;
  readonly netPremium: number;
  readonly commission: number;
  /** A term after the policy's current end: counts only if the client renews. */
  readonly projected: boolean;
  /** The policy has no Comisión; it is the 10% of prima neta. */
  readonly estimated: boolean;
}

export interface PolicyAmounts {
  readonly netPremium: number;
  readonly commission: number;
  readonly estimated: boolean;
}

export interface Term {
  readonly start: string;
  readonly months: number;
}

const INTERVALS: readonly (readonly [RegExp, number])[] = [
  [/MENSUAL/u, 1],
  [/BIMESTRAL/u, 2],
  [/CUATRIMESTRAL/u, 4],
  [/TRIMESTRAL/u, 3],
  [/SEMESTRAL/u, 6],
];

/** Months between receipts. Anual, contado, empty or unknown: one receipt a year. */
export function intervalMonths(frequency: string | null): number {
  const clean = (frequency ?? '').normalize('NFD').replace(/\p{M}/gu, '').toUpperCase();
  return INTERVALS.find(([pattern]) => pattern.test(clean))?.[1] ?? 12;
}

/** The policy's yearly prima neta and commission, or null when neither is known. */
export function policyAmounts(policy: FinancePolicy): PolicyAmounts | null {
  const net = policy.netPremium !== null && policy.netPremium > 0 ? policy.netPremium : null;
  if (policy.commission !== null && policy.commission > 0) {
    return { netPremium: net ?? 0, commission: policy.commission, estimated: false };
  }
  if (net === null) return null;
  return { netPremium: net, commission: net * DEFAULT_COMMISSION_RATE, estimated: true };
}

const yearOf = (day: string): number => Number(day.slice(0, 4));
const monthNumber = (day: string): number => Number(day.slice(5, 7));

/** `day` plus `n` months; a day past the month's end lands on its last day (Jan 31 → Feb 28). */
export function addMonths(day: string, n: number): string {
  const index = yearOf(day) * 12 + (monthNumber(day) - 1) + n;
  const year = Math.floor(index / 12);
  const month = (index % 12) + 1;
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const date = Math.min(Number(day.slice(8, 10)), last);
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(date).padStart(2, '0')}`;
}

export const monthOf = (day: string): string => day.slice(0, 7);

/** Whole months from `from` to `to` ('YYYY-MM' or full dates). */
export function monthsBetween(from: string, to: string): number {
  return (yearOf(to) - yearOf(from)) * 12 + (monthNumber(to) - monthNumber(from));
}

/**
 * The current term, from its dates. One known date, or an end on or before the start (a typing
 * mistake in the Excel), stands for a one-year term.
 */
export function currentTerm(policy: FinancePolicy): Term | null {
  const start = policy.startOn ?? (policy.endOn === null ? null : addMonths(policy.endOn, -12));
  if (start === null) return null;
  const months = policy.endOn === null ? 12 : monthsBetween(start, policy.endOn);
  return { start, months: months >= 1 ? months : 12 };
}

/** Receipt due dates of one term starting at `start`. */
export function dueDates(term: Term, interval: number): string[] {
  const step = Math.min(interval, term.months);
  const count = Math.max(1, Math.ceil(term.months / step));
  return Array.from({ length: count }, (_, i) => addMonths(term.start, i * step));
}

interface Range {
  readonly fromMonth: string;
  readonly toMonth: string;
  readonly currentMonth: string;
}

interface Due {
  readonly day: string;
  readonly projected: boolean;
  /** This receipt's part of the term's commission and prima neta. */
  readonly share: number;
}

function termDue(term: Term, interval: number, projected: boolean): Due[] {
  const days = dueDates(term, interval);
  return days.map((day) => ({ day, projected, share: 1 / days.length }));
}

/**
 * Due dates of the current term and, when it can renew, of the next terms up to `range.toMonth`.
 * A renewal is projected as a one-year term with the same commission.
 */
function termDues(policy: FinancePolicy, term: Term, range: Range): Due[] {
  const interval = intervalMonths(policy.paymentFrequency);
  const termEnd = addMonths(term.start, term.months);
  const canProject = !policy.cancelled && !policy.renewed && monthOf(termEnd) >= range.currentMonth;
  const out = termDue(term, interval, false);
  for (
    let start = termEnd;
    canProject && monthOf(start) <= range.toMonth;
    start = addMonths(start, 12)
  ) {
    out.push(...termDue({ start, months: 12 }, interval, true));
  }
  return out;
}

/** In the range, before any cancellation, and never a projection for a past month. */
function counts(
  due: Due & { readonly month: string },
  range: Range,
  cancelDate: string | null,
): boolean {
  const { month } = due;
  if (month < range.fromMonth || month > range.toMonth) return false;
  if (cancelDate !== null && due.day >= cancelDate) return false;
  return !due.projected || month >= range.currentMonth;
}

/**
 * Every receipt of `policy` whose commission lands between `fromMonth` and `toMonth` ('YYYY-MM').
 * A cancelled policy keeps the receipts due before its cancellation and is never projected; without a
 * cancellation date it counts nothing. Terms after the current one are projected only from
 * `currentMonth` on, and only for policies still current that month and not renewed yet.
 */
export function receiptsForPolicy(policy: FinancePolicy, range: Range): ScheduledReceipt[] {
  const amounts = policyAmounts(policy);
  const term = currentTerm(policy);
  if (amounts === null || term === null) return [];
  const cancelDate = policy.cancelled ? policy.cancelDate : null;
  if (policy.cancelled && cancelDate === null) return [];
  const out: ScheduledReceipt[] = [];
  for (const due of termDues(policy, term, range)) {
    const month = monthOf(addMonths(due.day, DEPOSIT_DELAY_MONTHS));
    if (!counts({ ...due, month }, range, cancelDate)) continue;
    out.push({
      policy,
      month,
      netPremium: amounts.netPremium * due.share,
      commission: amounts.commission * due.share,
      projected: due.projected,
      estimated: amounts.estimated,
    });
  }
  return out;
}

/**
 * Commission still to come in the current term from `fromDay`'s month on, that receipt included
 * (owner, 2026-12-13, option 2: a rejected monthly receipt puts the rest of the year at risk).
 * Without dates only one receipt's share is known.
 */
export function remainingTermCommission(policy: FinancePolicy, fromDay: string): number {
  const amounts = policyAmounts(policy);
  if (amounts === null) return 0;
  const term = currentTerm(policy);
  const interval = intervalMonths(policy.paymentFrequency);
  if (term === null) return (amounts.commission * Math.min(interval, 12)) / 12;
  const dues = dueDates(term, interval);
  const from = monthOf(fromDay);
  const left = dues.filter((due) => monthOf(due) >= from).length;
  // A receipt past the term's last due date is still that last receipt.
  return (amounts.commission * Math.max(1, left)) / dues.length;
}

/** The commission of a whole next term: what a renewal is worth. */
export function nextTermCommission(policy: FinancePolicy): number {
  return policyAmounts(policy)?.commission ?? 0;
}
