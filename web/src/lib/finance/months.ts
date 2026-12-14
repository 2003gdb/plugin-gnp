// Receipts grouped by month in a compact shape the browser receives once, so switching months on the
// Finanzas page needs no new request. Pure; shared by the server loader and the page.
import type { ReceiptStatus, StatusReceipt } from './collected';
import { addMonths, monthOf, type FinancePolicy } from './schedule';

/** What the month table shows of a policy. */
export interface PolicyView {
  readonly id: string;
  readonly insurer: string;
  readonly paymentFrequency: string | null;
  readonly clientName: string;
  readonly contactId: string | null;
}

/** One receipt; `policy` indexes `FinanceMonths.policies`. */
export interface MonthRow {
  readonly policy: number;
  readonly netPremium: number;
  readonly commission: number;
  readonly status: ReceiptStatus;
  readonly estimated: boolean;
}

/** A month's commission by status (owner, 2026-12-14: it counts once the payment is registered). */
export interface MonthTotals {
  readonly month: string;
  /** Prima neta of every receipt but renewals. */
  readonly netPremium: number;
  readonly collected: number;
  readonly pending: number;
  /** Calendar commission of a month before the insurer's first receipt report. */
  readonly unreported: number;
  /** Commission that counts only if the client renews. */
  readonly projected: number;
}

export interface MonthData extends MonthTotals {
  /** Cobrado, Por cobrar, sin reporte, then "si renueva"; each by commission, largest first. */
  readonly rows: readonly MonthRow[];
}

export interface FinanceMonths {
  readonly policies: readonly PolicyView[];
  /** Every month from the first to the last, ascending. */
  readonly months: readonly MonthData[];
}

export const shiftMonth = (month: string, n: number): string =>
  monthOf(addMonths(`${month}-01`, n));

const ORDER: readonly ReceiptStatus[] = ['cobrado', 'por_cobrar', 'sin_reporte', 'si_renueva'];
const byRow = (a: MonthRow, b: MonthRow): number =>
  a.status === b.status
    ? b.commission - a.commission
    : ORDER.indexOf(a.status) - ORDER.indexOf(b.status);

const TOTAL: Record<ReceiptStatus, keyof Omit<MonthTotals, 'month' | 'netPremium'>> = {
  cobrado: 'collected',
  por_cobrar: 'pending',
  sin_reporte: 'unreported',
  si_renueva: 'projected',
};

function totals(month: string, rows: readonly MonthRow[]): MonthTotals {
  const sums = { netPremium: 0, collected: 0, pending: 0, unreported: 0, projected: 0 };
  for (const r of rows) {
    sums[TOTAL[r.status]] += r.commission;
    if (r.status !== 'si_renueva') sums.netPremium += r.netPremium;
  }
  return { month, ...sums };
}

export function groupByMonth(
  receipts: readonly StatusReceipt[],
  range: { readonly fromMonth: string; readonly toMonth: string },
): FinanceMonths {
  const index = new Map<FinancePolicy, number>();
  const policies: PolicyView[] = [];
  const rows = new Map<string, MonthRow[]>();
  for (const r of receipts) {
    let at = index.get(r.policy);
    if (at === undefined) {
      at = policies.length;
      index.set(r.policy, at);
      const { id, insurer, paymentFrequency, clientName, contactId } = r.policy;
      policies.push({ id, insurer, paymentFrequency, clientName, contactId });
    }
    const list = rows.get(r.month) ?? [];
    list.push({
      policy: at,
      netPremium: r.netPremium,
      commission: r.commission,
      status: r.status,
      estimated: r.estimated,
    });
    rows.set(r.month, list);
  }

  const months: MonthData[] = [];
  for (let m = range.fromMonth; m <= range.toMonth; m = shiftMonth(m, 1)) {
    const list = (rows.get(m) ?? []).sort(byRow);
    months.push({ ...totals(m, list), rows: list });
  }
  return { policies, months };
}
