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
  /** Commission the insurer takes back for cancelled policies, as a positive amount. */
  readonly clawback: number;
}

export interface MonthData extends MonthTotals {
  /** Most urgent client first, then the client who pays most, then the dearest prima. */
  readonly rows: readonly MonthRow[];
}

/** Where each client first appears in Por atender (0 = the most urgent); clients not there are absent. */
export function queuePositions(
  items: readonly { readonly contactId: string | null }[],
): Map<string, number> {
  const positions = new Map<string, number>();
  items.forEach(({ contactId }, at) => {
    if (contactId !== null && !positions.has(contactId)) positions.set(contactId, at);
  });
  return positions;
}

export interface FinanceMonths {
  readonly policies: readonly PolicyView[];
  /** Every month from the first to the last, ascending. */
  readonly months: readonly MonthData[];
}

export const shiftMonth = (month: string, n: number): string =>
  monthOf(addMonths(`${month}-01`, n));

/**
 * One month's rows in the owner's order (2026-12-14): the client most urgent in Por atender first, then
 * the client who pays most this month (all their policies added up, kept together), then the dearest
 * prima. A row without a client counts as its own client.
 */
function sortRows(
  rows: MonthRow[],
  policies: readonly PolicyView[],
  positions: ReadonlyMap<string, number>,
): MonthRow[] {
  const clientOf = (r: MonthRow): string =>
    policies[r.policy]?.contactId ?? `policy:${policies[r.policy]?.id ?? ''}`;
  const paid = new Map<string, number>();
  for (const r of rows) {
    if (r.status !== 'descuento')
      paid.set(clientOf(r), (paid.get(clientOf(r)) ?? 0) + r.netPremium);
  }
  const urgency = (r: MonthRow): number => positions.get(clientOf(r)) ?? Number.MAX_SAFE_INTEGER;
  const spent = (r: MonthRow): number => paid.get(clientOf(r)) ?? 0;
  return rows.sort((a, b) => {
    const steps = [
      urgency(a) - urgency(b),
      spent(b) - spent(a),
      clientOf(a).localeCompare(clientOf(b)),
      b.netPremium - a.netPremium,
    ];
    return steps.find((step) => step !== 0) ?? 0;
  });
}

const TOTAL: Record<ReceiptStatus, keyof Omit<MonthTotals, 'month' | 'netPremium'>> = {
  cobrado: 'collected',
  por_cobrar: 'pending',
  sin_reporte: 'unreported',
  si_renueva: 'projected',
  descuento: 'clawback',
};

function totals(month: string, rows: readonly MonthRow[]): MonthTotals {
  const sums = {
    netPremium: 0,
    collected: 0,
    pending: 0,
    unreported: 0,
    projected: 0,
    clawback: 0,
  };
  for (const r of rows) {
    sums[TOTAL[r.status]] += Math.abs(r.commission);
    if (r.status !== 'si_renueva' && r.status !== 'descuento') sums.netPremium += r.netPremium;
  }
  return { month, ...sums };
}

export function groupByMonth(
  receipts: readonly StatusReceipt[],
  range: { readonly fromMonth: string; readonly toMonth: string },
  positions: ReadonlyMap<string, number> = new Map(),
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
    const list = sortRows(rows.get(m) ?? [], policies, positions);
    months.push({ ...totals(m, list), rows: list });
  }
  return { policies, months };
}
