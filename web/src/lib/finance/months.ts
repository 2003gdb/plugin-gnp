// Receipts grouped by month in a compact shape the browser receives once, so switching months on the
// Finanzas page needs no new request. Pure; shared by the server loader and the page.
import { addMonths, monthOf, type FinancePolicy, type ScheduledReceipt } from './schedule';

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
  readonly projected: boolean;
  readonly estimated: boolean;
}

export interface MonthTotals {
  readonly month: string;
  readonly netPremium: number;
  readonly commission: number;
  /** Commission that counts only if the client renews. */
  readonly projected: number;
}

export interface MonthData extends MonthTotals {
  /** Sure receipts first, then "si renueva", each by commission, largest first. */
  readonly rows: readonly MonthRow[];
}

export interface FinanceMonths {
  readonly policies: readonly PolicyView[];
  /** Every month from the first to the last, ascending. */
  readonly months: readonly MonthData[];
}

export const shiftMonth = (month: string, n: number): string =>
  monthOf(addMonths(`${month}-01`, n));

const byRow = (a: MonthRow, b: MonthRow): number =>
  a.projected === b.projected ? b.commission - a.commission : a.projected ? 1 : -1;

export function groupByMonth(
  receipts: readonly ScheduledReceipt[],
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
      projected: r.projected,
      estimated: r.estimated,
    });
    rows.set(r.month, list);
  }

  const months: MonthData[] = [];
  for (let m = range.fromMonth; m <= range.toMonth; m = shiftMonth(m, 1)) {
    const list = (rows.get(m) ?? []).sort(byRow);
    let netPremium = 0;
    let commission = 0;
    let projected = 0;
    for (const r of list) {
      if (r.projected) projected += r.commission;
      else {
        netPremium += r.netPremium;
        commission += r.commission;
      }
    }
    months.push({ month: m, netPremium, commission, projected, rows: list });
  }
  return { policies, months };
}
