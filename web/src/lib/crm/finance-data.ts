import 'server-only';
import { currentAdmin, isUuid } from '@/lib/admin/admins';
import { readAgendaSession } from '@/lib/crm/agenda-session';
import { createAdminClient } from '@/lib/supabase/admin';
import type { CommissionDeposit, FinancePolicy, FinanceReceipt } from './finance';

export async function financeActor(
  viewAs: string | undefined,
): Promise<{ agent: string; actor: string } | null> {
  if (viewAs === undefined) {
    const session = await readAgendaSession();
    return session.ok ? { agent: session.value.agentId, actor: session.value.agentId } : null;
  }
  if (!isUuid(viewAs)) return null;
  const admin = await currentAdmin();
  return admin === null ? null : { agent: viewAs, actor: admin.id };
}

const PAGE_SIZE = 500;
async function allRows<T>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
): Promise<T[]> {
  const rows: T[] = [];
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const { data, error } = await page(offset, offset + PAGE_SIZE - 1);
    if (error !== null || data === null) throw new Error('No se pudo cargar Finanzas.');
    rows.push(...data);
    if (data.length < PAGE_SIZE) return rows;
  }
}

export interface FinanceData {
  policies: FinancePolicy[];
  receipts: FinanceReceipt[];
  deposits: CommissionDeposit[];
}

export async function financeData(agent: string, ids?: string[]): Promise<FinanceData> {
  if (ids?.length === 0) return { policies: [], receipts: [], deposits: [] };
  const db = createAdminClient();
  const policies = db
    .from('policies')
    .select(
      'id, insurer, policy_number, previous_policy_number, renewal_policy_number, start_on, end_on, cancelled, total_premium, payments_count, payment_status, commission, commission_paid, commission_expected_on',
    )
    .eq('agent_id', agent);
  const receipts = db
    .from('policy_receipts')
    .select('id, policy_id, number, amount, due_on, paid_amount, payment_method')
    .eq('agent_id', agent);
  const deposits = db
    .from('policy_commission_deposits')
    .select('id, policy_id, amount, deposited_on')
    .eq('agent_id', agent);
  if (ids !== undefined) {
    policies.in('id', ids);
    receipts.in('policy_id', ids);
    deposits.in('policy_id', ids);
  }
  const [policyRows, receiptRows, depositRows] = await Promise.all([
    allRows<FinancePolicy>((from, to) => policies.order('id').range(from, to)),
    allRows<FinanceReceipt>((from, to) => receipts.order('id').range(from, to)),
    allRows<CommissionDeposit>((from, to) => deposits.order('id').range(from, to)),
  ]);
  return { policies: policyRows, receipts: receiptRows, deposits: depositRows };
}
