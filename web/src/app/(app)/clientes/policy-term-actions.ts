'use server';

import { uuidSchema } from '@insurance-agent-platform/contracts';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { actorFor } from '@/lib/crm/portfolio-actor';
import { enginePortalSession } from '@/lib/engine-portal/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { logger } from '@/platform/logger';

const termReview = z.strictObject({
  policyId: uuidSchema,
  expectedUpdatedAt: z.iso.datetime({ offset: true }),
  evidenceRef: z
    .string()
    .trim()
    .min(1)
    .max(256)
    .regex(/^[^\p{Cc}\p{Zl}\p{Zp}]+$/u),
  agentId: uuidSchema.optional(),
  conversationId: uuidSchema.optional(),
});

export type PolicyTermResult = { ok: true } | { ok: false; error: string };
const INVALID_FORM = {
  ok: false,
  error: 'Revisa la ficha y la referencia del documento de emisión.',
} as const;
const CASE_WRITE_FORBIDDEN = {
  ok: false,
  error: 'Verifica tu sesión como propietario para vincular esta póliza al expediente.',
} as const;

interface ReviewActor {
  readonly agent: string;
  readonly actor: string;
}

async function ownerOfLinkedCase(agent: string): Promise<boolean> {
  const session = await enginePortalSession();
  return session.ok && session.value.role === 'agent_owner' && session.value.tenantId === agent;
}

function sqlReviewFailure(code: string): PolicyTermResult {
  if (code === 'P2101')
    return {
      ok: false,
      error: 'El expediente debe estar vinculado al único contratante de la póliza.',
    };
  if (code === 'P2102')
    return { ok: false, error: 'La póliza ya tiene otro expediente de origen.' };
  logger.error('policy_term_confirmation_failed', { code });
  return { ok: false, error: 'No se pudo guardar la confirmación. Intenta de nuevo.' };
}

/** The RPC locks and rechecks the policy before recording its currently displayed term. */
async function saveReview(
  review: z.output<typeof termReview>,
  who: ReviewActor,
): Promise<PolicyTermResult> {
  const args = {
    p_agent: who.agent,
    p_actor: who.actor,
    p_policy: review.policyId,
    p_expected_updated_at: review.expectedUpdatedAt,
    p_evidence_ref: review.evidenceRef,
  };
  const db = createAdminClient();
  const { data, error } = await (review.conversationId === undefined
    ? db.rpc('confirm_policy_term', args)
    : db.rpc('confirm_policy_term_for_case', { ...args, p_conversation: review.conversationId }));
  if (error !== null) return sqlReviewFailure(error.code);
  if (!uuidSchema.safeParse(data).success)
    return {
      ok: false,
      error:
        'Recarga la ficha y revisa el número, las fechas y el estado de la póliza para confirmar.',
    };
  if (review.conversationId !== undefined)
    revalidatePath(`/clientes/casos/${review.conversationId.toLowerCase()}`);
  return { ok: true };
}

export async function confirmPolicyTermAction(input: unknown): Promise<PolicyTermResult> {
  if (!(input instanceof FormData)) return INVALID_FORM;
  const parsed = termReview.safeParse(Object.fromEntries(input));
  if (!parsed.success) return INVALID_FORM;

  const review = parsed.data;
  if (review.conversationId !== undefined && review.agentId !== undefined)
    return CASE_WRITE_FORBIDDEN;
  const who = await actorFor(review.agentId, 'write');
  if (who === null)
    return { ok: false, error: 'Tu sesión no tiene permiso para confirmar esta vigencia.' };
  if (review.conversationId !== undefined && !(await ownerOfLinkedCase(who.agent)))
    return CASE_WRITE_FORBIDDEN;
  return saveReview(review, who);
}
