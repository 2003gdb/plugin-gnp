import 'server-only';

// Reads everything the Finanzas page shows for one agent: the policies' prima neta and commission by
// month, and what following up clients is worth. Read only; every query is scoped by agent_id.
import { buildAttentionQueue } from '@/lib/crm/attention-queue';
import { loadAttentionInputs } from '@/lib/crm/attention-queue-data';
import { mexicoToday } from '@/lib/crm/carrier-status';
import { createAdminClient } from '@/lib/supabase/admin';
import { logger } from '@/platform/logger';
import { withStatus } from './collected';
import { computeFollowupSavings, type FollowupSavings } from './followup-savings';
import { groupByMonth, queuePositions, shiftMonth, type FinanceMonths } from './months';
import { loadPaidReceipts } from './paid-data';
import { monthOf, policyAmounts, receiptsForPolicy, type FinancePolicy } from './schedule';

export interface FinanceView extends FinanceMonths {
  readonly currentMonth: string;
  /** The month the page opens on (?mes=). */
  readonly month: string;
  readonly savings: FollowupSavings;
  /** Active policies without prima neta or commission, or without dates: they count nothing. */
  readonly uncounted: number;
}

/** Months the browser receives: the last 12, the next 12, and the requested one. */
const PAST_MONTHS = 12;
const NEXT_MONTHS = 11;

const PAGE = 1000;
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/u;

/** `?mes=YYYY-MM`, or the current month. */
export function parseMonth(raw: string | string[] | undefined, currentMonth: string): string {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return value !== undefined && MONTH.test(value) ? value : currentMonth;
}

interface PolicyRow {
  readonly id: string;
  readonly insurer: string;
  readonly policy_number: string | null;
  readonly previous_policy_number: string | null;
  readonly renewal_policy_number: string | null;
  readonly line: string | null;
  readonly payment_frequency: string | null;
  readonly start_on: string | null;
  readonly end_on: string | null;
  readonly cancelled: boolean;
  readonly cancel_date: string | null;
  readonly net_premium: number | null;
  readonly commission: number | null;
}

async function fetchPolicies(agentId: string): Promise<PolicyRow[]> {
  const db = createAdminClient();
  const rows: PolicyRow[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await db
      .from('policies')
      .select(
        'id, insurer, policy_number, previous_policy_number, renewal_policy_number, line, payment_frequency, start_on, end_on, cancelled, cancel_date, net_premium, commission',
      )
      .eq('agent_id', agentId)
      .order('id')
      .range(from, from + PAGE - 1);
    if (error !== null) {
      logger.error('finance_policies_read_failed', { code: error.code });
      throw new Error('No se pudieron cargar tus pólizas.', { cause: error });
    }
    rows.push(...data);
    if (data.length < PAGE) return rows;
  }
}

function toFinancePolicies(
  rows: readonly PolicyRow[],
  clients: ReadonlyMap<string, { readonly id: string; readonly name: string }>,
): FinancePolicy[] {
  const succeeded = new Set(
    rows.map((r) => r.previous_policy_number ?? '').filter((n) => n !== ''),
  );
  return rows.map((r) => {
    const client = clients.get(r.id);
    return {
      id: r.id,
      insurer: r.insurer,
      policyNumber: r.policy_number,
      line: r.line,
      paymentFrequency: r.payment_frequency,
      startOn: r.start_on,
      endOn: r.end_on,
      cancelled: r.cancelled,
      cancelDate: r.cancel_date,
      netPremium: r.net_premium,
      commission: r.commission,
      renewed:
        (r.renewal_policy_number ?? '') !== '' ||
        (r.policy_number !== null && succeeded.has(r.policy_number)),
      contactId: client?.id ?? null,
      clientName: client?.name ?? '',
    };
  });
}

export async function loadFinance(
  agentId: string,
  rawMonth: string | string[] | undefined,
): Promise<FinanceView> {
  const today = mexicoToday();
  const currentMonth = monthOf(today);
  const month = parseMonth(rawMonth, currentMonth);
  const [inputs, policyRows, paid] = await Promise.all([
    loadAttentionInputs(agentId),
    fetchPolicies(agentId),
    loadPaidReceipts(agentId),
  ]);

  // The client of each policy: its contratante, or else the first person on it.
  const names = new Map(inputs.contacts.map((c) => [c.id, c.name]));
  const clients = new Map<string, { id: string; name: string }>();
  for (const link of inputs.policyPeople) {
    const name = names.get(link.contact_id);
    if (name === undefined) continue;
    if (link.role === 'contratante' || !clients.has(link.policy_id)) {
      clients.set(link.policy_id, { id: link.contact_id, name });
    }
  }
  const policies = toFinancePolicies(policyRows, clients);

  const first = shiftMonth(currentMonth, -PAST_MONTHS);
  const last = shiftMonth(currentMonth, NEXT_MONTHS);
  const range = {
    fromMonth: month < first ? month : first,
    toMonth: month > last ? month : last,
    currentMonth,
  };
  const scheduled = policies.flatMap((p) => receiptsForPolicy(p, range));
  const queue = buildAttentionQueue({ ...inputs, today, hasBotEngine: false });
  // Rows follow the order of Por atender: the client it asks to attend first comes first.
  const positions = queuePositions([...queue.urgent, ...queue.next, ...queue.contacted]);
  const grouped = groupByMonth(withStatus({ scheduled, paid, policies, range }), range, positions);
  const savings = computeFollowupSavings({
    today,
    openItems: [...queue.urgent, ...queue.next, ...queue.contacted],
    followups: inputs.followups,
    receipts: inputs.receipts,
    renewals: inputs.renewals,
    policies,
  });
  const uncounted = policies.filter(
    (p) => !p.cancelled && (policyAmounts(p) === null || (p.startOn === null && p.endOn === null)),
  ).length;

  return { ...grouped, currentMonth, month, savings, uncounted };
}
