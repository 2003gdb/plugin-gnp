export interface FinancePolicy {
  readonly id: string;
  readonly insurer: string;
  readonly policy_number: string | null;
  readonly previous_policy_number: string | null;
  readonly renewal_policy_number: string | null;
  readonly start_on: string | null;
  readonly end_on: string | null;
  readonly cancelled: boolean;
  readonly total_premium: number | null;
  readonly payments_count: number | null;
  readonly payment_status: string | null;
  readonly commission: number | null;
  readonly commission_paid: string | null;
  readonly commission_expected_on: string | null;
}

export interface FinanceReceipt {
  readonly id: string;
  readonly policy_id: string;
  readonly number: number;
  readonly amount: number;
  readonly due_on: string;
  readonly paid_amount: number;
  readonly payment_method: string | null;
}

export interface CommissionDeposit {
  readonly id: string;
  readonly policy_id: string;
  readonly amount: number;
  readonly deposited_on: string;
}

export const cents = (amount: number): number => Math.round(amount * 100);

function normalized(status: string | null): string {
  return (status ?? '').trim().toLocaleLowerCase('es-MX');
}

function importedStatus(status: string | null): string {
  switch (normalized(status)) {
    case 'pagada':
    case 'pagado':
      return 'Pagada';
    case 'pendiente':
      return 'Pendiente';
    case 'parcialmente pagada':
    case 'parcial':
      return 'Parcialmente pagada';
    case 'vencida':
    case 'vencido':
      return 'Vencida';
    default:
      return 'Sin confirmar';
  }
}

export function paymentSummary(
  policy: FinancePolicy,
  receipts: readonly FinanceReceipt[],
  today: string,
): { status: string; balance: number | null } {
  const expected = policy.total_premium === null ? null : cents(policy.total_premium);
  const billed = receipts.reduce((total, receipt) => total + cents(receipt.amount), 0);
  const paid = receipts.reduce((total, receipt) => total + cents(receipt.paid_amount), 0);
  const pastDue = receipts.some(
    (receipt) => receipt.due_on < today && cents(receipt.paid_amount) < cents(receipt.amount),
  );
  const complete =
    receipts.length > 0 &&
    expected === billed &&
    (policy.payments_count === null || policy.payments_count === receipts.length);
  if (!complete) return { status: importedStatus(policy.payment_status), balance: null };
  if (paid === billed) return { status: 'Pagada', balance: 0 };
  const status = pastDue ? 'Vencida' : paid > 0 ? 'Parcialmente pagada' : 'Pendiente';
  return { status, balance: (billed - paid) / 100 };
}

export function commissionSummary(
  policy: FinancePolicy,
  deposits: readonly CommissionDeposit[],
): { collected: number | null; outstanding: number | null; undated: boolean } {
  const legacyPaid = importedStatus(policy.commission_paid) === 'Pagada';
  const deposited = deposits.reduce((total, deposit) => total + cents(deposit.amount), 0);
  const expected = policy.commission === null ? null : cents(policy.commission);
  const undated = legacyPaid && (expected === null ? deposits.length === 0 : deposited < expected);
  return {
    collected: undated ? policy.commission : deposited / 100,
    outstanding:
      legacyPaid || expected === null
        ? legacyPaid
          ? 0
          : null
        : Math.max(0, expected - deposited) / 100,
    undated,
  };
}

const calendar = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Mexico_City' });
const currency = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' });
export const financeToday = (): string => calendar.format(new Date());
export const moneyText = (amount: number | null): string =>
  amount === null ? '—' : currency.format(amount);

export function financeGroups<T extends { policy_id: string }>(
  rows: readonly T[],
): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const group = groups.get(row.policy_id);
    if (group === undefined) groups.set(row.policy_id, [row]);
    else group.push(row);
  }
  return groups;
}

interface ReportPayment {
  policy: FinancePolicy;
  balance: number | null;
  status: string;
  due: string | null;
}

export interface FinanceReport {
  totals: {
    premiums: number;
    clientPending: number;
    commissionCollected: number;
    commissionPending: number;
    forecast: number;
    withoutForecast: number;
    undatedCollected: number;
  };
  pending: ReportPayment[];
  unconfirmed: ReportPayment[];
  renewals: FinancePolicy[];
}

function renewalWindow(policies: FinancePolicy[], today: string): FinancePolicy[] {
  const end = new Date(`${today}T00:00:00Z`);
  end.setUTCDate(end.getUTCDate() + 30);
  const cutoff = end.toISOString().slice(0, 10);
  const key = (insurer: string, number: string | null) => JSON.stringify([insurer, number]);
  const renewed = new Set(policies.map((p) => key(p.insurer, p.previous_policy_number)));
  return policies
    .filter(
      (policy) =>
        policy.end_on !== null &&
        policy.end_on >= today &&
        policy.end_on <= cutoff &&
        (policy.renewal_policy_number ?? '') === '' &&
        (policy.policy_number === null || !renewed.has(key(policy.insurer, policy.policy_number))),
    )
    .sort((a, b) => (a.end_on ?? '').localeCompare(b.end_on ?? ''));
}

function reportPayment(
  policy: FinancePolicy,
  receipts: FinanceReceipt[],
  today: string,
): ReportPayment {
  const { status, balance } = paymentSummary(policy, receipts, today);
  const due =
    balance === null
      ? null
      : (receipts
          .filter((r) => r.amount > r.paid_amount)
          .map((r) => r.due_on)
          .sort()[0] ?? null);
  return { policy, status, balance, due };
}

function reportCommissions(
  policies: FinancePolicy[],
  deposits: CommissionDeposit[],
  month: string,
): Pick<
  FinanceReport['totals'],
  'commissionCollected' | 'commissionPending' | 'forecast' | 'withoutForecast' | 'undatedCollected'
> {
  const grouped = financeGroups(deposits);
  const totals = {
    commissionCollected: 0,
    commissionPending: 0,
    forecast: 0,
    withoutForecast: 0,
    undatedCollected: 0,
  };
  for (const deposit of deposits) {
    if (deposit.deposited_on.startsWith(month)) totals.commissionCollected += cents(deposit.amount);
  }
  for (const policy of policies) {
    const dated = grouped.get(policy.id) ?? [];
    const summary = commissionSummary(policy, dated);
    if (summary.undated && summary.collected !== null) {
      const deposited = dated.reduce((sum, deposit) => sum + cents(deposit.amount), 0);
      totals.undatedCollected += cents(summary.collected) - deposited;
    }
    if (policy.cancelled) continue;
    const outstanding = cents(Number(summary.outstanding));
    totals.commissionPending += outstanding;
    if (policy.commission_expected_on === null) totals.withoutForecast += outstanding;
    else if (policy.commission_expected_on.startsWith(month)) totals.forecast += outstanding;
  }
  return totals;
}

export function financeReport(
  data: { policies: FinancePolicy[]; receipts: FinanceReceipt[]; deposits: CommissionDeposit[] },
  month: string,
  today: string,
): FinanceReport {
  const receipts = financeGroups(data.receipts);
  const active = data.policies.filter((policy) => !policy.cancelled);
  const payments = active.map((policy) =>
    reportPayment(policy, receipts.get(policy.id) ?? [], today),
  );
  const pending = payments
    .filter((payment) => (payment.balance ?? 0) > 0)
    .sort((a, b) => (a.due ?? '').localeCompare(b.due ?? ''));
  const unconfirmed = payments.filter(
    (payment) => payment.balance === null && payment.status !== 'Pagada',
  );
  return {
    totals: {
      premiums: active
        .filter(({ start_on }) => start_on?.startsWith(month) === true)
        .reduce((sum, policy) => sum + cents(policy.total_premium ?? 0), 0),
      clientPending: pending.reduce((sum, payment) => sum + cents(payment.balance ?? 0), 0),
      ...reportCommissions(data.policies, data.deposits, month),
    },
    pending,
    unconfirmed,
    renewals: renewalWindow(active, today),
  };
}

export function isFinanceMonth(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/u.test(value);
}
