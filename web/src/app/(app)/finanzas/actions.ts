'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { financeActor, financeData, type FinanceData } from '@/lib/crm/finance-data';
import { actorFor } from '@/lib/crm/portfolio-actor';
import { createAdminClient } from '@/lib/supabase/admin';

export async function loadPolicyFinances(ids: string[], viewAs?: string): Promise<FinanceData> {
  const parsed = z.array(z.uuid()).max(100).safeParse(ids);
  const who = await financeActor(viewAs);
  if (who === null || !parsed.success) throw new Error('No se pudo cargar Finanzas.');
  return financeData(who.agent, parsed.data);
}

const positiveAmount = z.number().min(0.01).max(999999999999.99).multipleOf(0.01);
const mutation = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('receipt'),
    id: z.uuid(),
    number: z.number().int().min(1).max(120),
    amount: positiveAmount,
    due_on: z.iso.date(),
    paid_amount: z.number().min(0).max(999999999999.99).multipleOf(0.01),
    payment_method: z.string().trim().max(60).nullable(),
  }),
  z.object({
    kind: z.literal('deposit'),
    id: z.uuid(),
    amount: positiveAmount,
    deposited_on: z.iso.date(),
  }),
  z.object({ kind: z.literal('forecast'), date: z.iso.date().nullable() }),
]);

export async function savePolicyFinance(input: {
  policy: string;
  viewAs?: string;
  value: unknown;
}): Promise<string | null> {
  const parsed = mutation.safeParse(input.value);
  if (!z.uuid().safeParse(input.policy).success || !parsed.success) return 'Revisa los datos.';
  const who = await actorFor(input.viewAs);
  if (who === null) return 'No tienes permiso para editar esta póliza.';
  const { kind, ...value } = parsed.data;
  if (parsed.data.kind === 'receipt' && parsed.data.paid_amount > parsed.data.amount) {
    return 'El importe pagado supera el importe del recibo.';
  }
  const { error } = await createAdminClient().rpc('save_policy_finance', {
    p_agent: who.agent,
    p_actor: who.actor,
    p_policy: input.policy,
    p_kind: kind,
    p_value: value,
  });
  if (error !== null) return 'No se pudo guardar. Revisa los datos e intenta de nuevo.';
  revalidatePath('/finanzas');
  revalidatePath('/admin/ver/[agentId]/finanzas', 'page');
  return null;
}
