// Which commission César already has (owner, 2026-12-14): it comes in only when the client pays and the
// insurer's report registers it. Each receipt of the calendar is Cobrado, Por cobrar, "sin reporte"
// (a month before the insurer's first receipt report) or "si renueva". Pure.
import {
  addMonths,
  intervalMonths,
  monthOf,
  policyAmounts,
  type FinancePolicy,
  type ScheduledReceipt,
} from './schedule';

/** `descuento`: commission the insurer takes back for a cancelled policy (negative; see clawback.ts). */
export type ReceiptStatus = 'cobrado' | 'por_cobrar' | 'sin_reporte' | 'si_renueva' | 'descuento';

export interface StatusReceipt extends ScheduledReceipt {
  readonly status: ReceiptStatus;
}

/** One receipt the insurer's paid report shows. */
export interface PaidReceipt {
  readonly carrier: string;
  readonly policyNumber: string;
  readonly periodStart: string | null;
  readonly paidOn: string;
}

interface Range {
  readonly fromMonth: string;
  readonly toMonth: string;
  readonly currentMonth: string;
}

/** "Quálitas" and "qualitas" are the same insurer. */
export const insurerKey = (name: string): string =>
  name
    .normalize('NFD')
    .replace(/[^A-Za-z]/gu, '')
    .toLowerCase();
/** Reports and the portfolio write the same number with or without leading zeros. */
export const policyKey = (insurer: string, number: string): string =>
  `${insurerKey(insurer)}|${number.trim().replace(/^0+/u, '').toUpperCase()}`;

/** First month each insurer has a paid report for: earlier months are "sin reporte". */
function coverage(paid: readonly PaidReceipt[]): Map<string, string> {
  const first = new Map<string, string>();
  for (const r of paid) {
    const carrier = insurerKey(r.carrier);
    const month = monthOf(r.paidOn);
    const known = first.get(carrier);
    if (known === undefined || month < known) first.set(carrier, month);
  }
  return first;
}

/** A paid receipt as commission in the month the client paid. */
function collect(policy: FinancePolicy, paid: PaidReceipt): StatusReceipt | null {
  const amounts = policyAmounts(policy);
  if (amounts === null) return null;
  const share = Math.min(intervalMonths(policy.paymentFrequency), 12) / 12;
  return {
    policy,
    month: monthOf(paid.paidOn),
    netPremium: amounts.netPremium * share,
    commission: amounts.commission * share,
    projected: false,
    estimated: amounts.estimated,
    status: 'cobrado',
  };
}

/** The calendar receipt a payment settles: its period starts within that receipt's interval. */
function settles(receipt: ScheduledReceipt, paid: readonly PaidReceipt[]): boolean {
  const interval = intervalMonths(receipt.policy.paymentFrequency);
  const end = monthOf(addMonths(`${receipt.month}-01`, interval));
  return paid.some((p) => {
    const period = monthOf(p.periodStart ?? p.paidOn);
    return period >= receipt.month && period < end;
  });
}

function calendarStatus(
  receipt: ScheduledReceipt,
  first: string | undefined,
  currentMonth: string,
): ReceiptStatus {
  if (receipt.projected) return 'si_renueva';
  const before = first === undefined ? receipt.month < currentMonth : receipt.month < first;
  return before ? 'sin_reporte' : 'por_cobrar';
}

interface Input {
  readonly scheduled: readonly ScheduledReceipt[];
  readonly paid: readonly PaidReceipt[];
  readonly policies: readonly FinancePolicy[];
  readonly range: Range;
}

/** Paid receipts as Cobrado inside the range, and each policy's payments. */
function collectPaid(input: Input): {
  collected: StatusReceipt[];
  paidBy: Map<FinancePolicy, PaidReceipt[]>;
} {
  const { range } = input;
  const byNumber = new Map<string, FinancePolicy>();
  for (const p of input.policies) {
    if (p.policyNumber !== null) byNumber.set(policyKey(p.insurer, p.policyNumber), p);
  }
  const paidBy = new Map<FinancePolicy, PaidReceipt[]>();
  const collected: StatusReceipt[] = [];
  for (const r of input.paid) {
    const policy = byNumber.get(policyKey(r.carrier, r.policyNumber));
    if (policy === undefined) continue;
    paidBy.set(policy, [...(paidBy.get(policy) ?? []), r]);
    const one = collect(policy, r);
    if (one !== null && one.month >= range.fromMonth && one.month <= range.toMonth) {
      collected.push(one);
    }
  }
  return { collected, paidBy };
}

/**
 * The calendar's receipts with their status, plus the paid receipts as Cobrado in the month the client
 * paid. A calendar receipt a payment settles is dropped: the payment stands for it.
 */
export function withStatus(input: Input): StatusReceipt[] {
  const { collected, paidBy } = collectPaid(input);
  const first = coverage(input.paid);
  const out = collected;
  for (const r of input.scheduled) {
    if (!r.projected && settles(r, paidBy.get(r.policy) ?? [])) continue;
    const carrierFirst = first.get(insurerKey(r.policy.insurer));
    out.push({ ...r, status: calendarStatus(r, carrierFirst, input.range.currentMonth) });
  }
  return out;
}
