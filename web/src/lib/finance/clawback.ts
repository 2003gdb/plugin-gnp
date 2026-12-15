// What the insurer takes back when a policy is cancelled (owner, 2026-12-15): GNP discounts it from the
// next weekly commission payment. Only a cancellation that returns prima to the client costs César
// commission; a cancellation for falta de pago returns nothing (the unpaid receipt never paid him).
// Pure; dates are 'YYYY-MM-DD'.
import { CLAWBACK_RATE, REFUNDED_SHARE } from './assumptions';
import type { StatusReceipt } from './collected';
import {
  addMonths,
  currentTerm,
  dueDates,
  intervalMonths,
  monthOf,
  policyAmounts,
  type FinancePolicy,
} from './schedule';

const DAY_MS = 86_400_000;
const days = (from: string, to: string): number =>
  (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS;

/**
 * Share of the term's prima neta not used by `cancelDate`: of each receipt due before the cancellation,
 * the days it still covered after it. GNP calculates with bases registered at the CNSF; days are the
 * closest public stand-in.
 */
export function unusedShare(policy: FinancePolicy, cancelDate: string): number {
  const term = currentTerm(policy);
  if (term === null) return 0;
  const step = Math.min(intervalMonths(policy.paymentFrequency), term.months);
  const dues = dueDates(term, intervalMonths(policy.paymentFrequency));
  let share = 0;
  for (const due of dues) {
    if (due >= cancelDate) continue;
    const end = addMonths(due, step);
    if (end <= cancelDate) continue;
    share += days(cancelDate, end) / days(due, end) / dues.length;
  }
  return share;
}

/**
 * The commission discount of a cancelled policy, in the month it was cancelled, or null when nothing
 * goes back: falta de pago, pérdida total (only untouched coverages, amount unknown), sustitución, or
 * no cause given. Its prima neta is what the client gets back; its commission is negative.
 */
export function clawbackFor(policy: FinancePolicy): StatusReceipt | null {
  const refunded = policy.cancelCause === null ? undefined : REFUNDED_SHARE[policy.cancelCause];
  const amounts = policyAmounts(policy);
  if (!policy.cancelled || policy.cancelDate === null || refunded === undefined || amounts === null)
    return null;
  const unused = unusedShare(policy, policy.cancelDate) * refunded;
  if (unused <= 0) return null;
  // 10% of the prima neta returned; with only Comisión known, the same share of it.
  const discount =
    amounts.netPremium > 0
      ? amounts.netPremium * unused * CLAWBACK_RATE
      : amounts.commission * unused;
  return {
    policy,
    month: monthOf(policy.cancelDate),
    netPremium: amounts.netPremium * unused,
    commission: -discount,
    projected: false,
    estimated: true,
    status: 'descuento',
  };
}
