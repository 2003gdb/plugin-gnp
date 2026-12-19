'use server';

// "¿A quién cubre?" on a Vida or Gastos médicos policy: the agent picks the covered person from the
// client's family (or nobody). Stored as the policy's one "asegurado" link; the change is recorded.
import { isUuid } from '@/lib/admin/admins';
import { INSURED_LINES } from '@/lib/crm/policy-lines';
import { actorFor } from '@/lib/crm/portfolio-actor';
import { createAdminClient } from '@/lib/supabase/admin';
import { logger } from '@/platform/logger';
import type { ActionResult } from './portfolio-actions';

const FAILED: ActionResult = { ok: false, error: 'No se pudo guardar. Intenta de nuevo.' };

export async function setPolicyInsuredAction(input: {
  policyId: string;
  /** The covered person, or null to clear it. */
  contactId: string | null;
  agentId?: string;
}): Promise<ActionResult> {
  const who = await actorFor(input.agentId, 'write');
  if (who === null) return { ok: false, error: 'No tienes permiso para cambiar este cliente.' };
  if (!isUuid(input.policyId) || (input.contactId !== null && !isUuid(input.contactId)))
    return { ok: false, error: 'Datos no válidos.' };
  const db = createAdminClient();

  const [policyRes, contactRes, currentRes] = await Promise.all([
    db
      .from('policies')
      .select('line')
      .eq('agent_id', who.agent)
      .eq('id', input.policyId)
      .maybeSingle(),
    input.contactId === null
      ? Promise.resolve({ data: { id: null }, error: null })
      : db
          .from('contacts')
          .select('id')
          .eq('agent_id', who.agent)
          .eq('id', input.contactId)
          .maybeSingle(),
    db
      .from('policy_people')
      .select('contact_id')
      .eq('agent_id', who.agent)
      .eq('policy_id', input.policyId)
      .eq('role', 'asegurado'),
  ]);
  if (policyRes.error !== null || contactRes.error !== null || currentRes.error !== null) {
    logger.error('policy_insured_read_failed', {
      code: (policyRes.error ?? contactRes.error ?? currentRes.error)?.code,
    });
    return FAILED;
  }
  const line = policyRes.data?.line ?? null;
  if (line === null || !INSURED_LINES.has(line) || contactRes.data === null)
    return { ok: false, error: 'Datos no válidos.' };
  const before = currentRes.data.map((row) => row.contact_id);
  if (before.length === 1 && before[0] === input.contactId) return { ok: true };

  const removed = await db
    .from('policy_people')
    .delete()
    .eq('agent_id', who.agent)
    .eq('policy_id', input.policyId)
    .eq('role', 'asegurado');
  if (removed.error !== null) {
    logger.error('policy_insured_clear_failed', { code: removed.error.code });
    return FAILED;
  }
  if (input.contactId !== null) {
    const added = await db.from('policy_people').insert({
      agent_id: who.agent,
      policy_id: input.policyId,
      contact_id: input.contactId,
      role: 'asegurado',
    });
    if (added.error !== null) {
      logger.error('policy_insured_set_failed', { code: added.error.code });
      return FAILED;
    }
  }
  const logged = await db.from('field_changes').insert({
    agent_id: who.agent,
    entity: 'policy',
    entity_id: input.policyId,
    field: 'asegurado',
    old_value: before.length === 0 ? null : before,
    new_value: input.contactId,
    changed_by: who.actor,
  });
  // The pick is saved; a missing history row is logged, not shown to the agent.
  if (logged.error !== null) logger.error('policy_insured_log_failed', { code: logged.error.code });
  logger.info('policy_insured_set', { agent: who.agent, actor: who.actor });
  return { ok: true };
}
