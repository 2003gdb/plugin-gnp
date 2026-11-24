'use server';

// The client's type, insurance lines and policy, from the client's page. RLS keeps it to own rows.
import { revalidatePath } from 'next/cache';
import { getCurrentAgent } from '@/lib/auth';
import { policySchema } from '@/lib/crm/policy';
import { createClient } from '@/lib/supabase/server';
import { logger } from '@/platform/logger';
import type { ActionResult } from '@/types';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NOT_FOUND = 'No encontramos este cliente.';

function fail(error: string): { ok: false; error: string } {
  return { ok: false, error };
}

export async function updateContactPolicy(
  contactId: string,
  input: unknown,
): Promise<ActionResult> {
  if (typeof contactId !== 'string' || !UUID.test(contactId)) return fail(NOT_FOUND);
  const parsed = policySchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? 'Datos no válidos.');
  if ((await getCurrentAgent()) === null) return fail('Tu sesión terminó. Vuelve a entrar.');

  const p = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('contacts')
    .update({
      client_type: p.clientType,
      lines: p.lines,
      next_contact_on: p.nextContactOn,
      policy_number: p.policyNumber,
      policy_start_on: p.policyStartOn,
      coverage: p.coverage,
    })
    .eq('id', contactId)
    .select('id');
  if (error !== null) {
    logger.error('update_contact_policy_failed', { error });
    return fail('No se pudo guardar. Intenta de nuevo.');
  }
  if (data.length === 0) return fail(NOT_FOUND);
  revalidatePath('/clientes');
  revalidatePath(`/clientes/${contactId}`);
  return { ok: true };
}
