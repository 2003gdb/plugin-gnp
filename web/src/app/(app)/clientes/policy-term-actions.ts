'use server';

import { uuidSchema } from '@insurance-agent-platform/contracts';
import { z } from 'zod';
import { actorFor } from '@/lib/crm/portfolio-actor';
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
});

export type PolicyTermResult = { ok: true } | { ok: false; error: string };
const INVALID_FORM = {
  ok: false,
  error: 'Revisa la ficha y la referencia del documento de emisión.',
} as const;

/** The RPC locks and rechecks the policy before recording its currently displayed term. */
export async function confirmPolicyTermAction(input: unknown): Promise<PolicyTermResult> {
  if (!(input instanceof FormData)) return INVALID_FORM;
  const parsed = termReview.safeParse(Object.fromEntries(input));
  if (!parsed.success) return INVALID_FORM;

  const review = parsed.data;
  const who = await actorFor(review.agentId, 'write');
  if (who === null)
    return { ok: false, error: 'Tu sesión no tiene permiso para confirmar esta vigencia.' };

  const { data, error } = await createAdminClient().rpc('confirm_policy_term', {
    p_agent: who.agent,
    p_actor: who.actor,
    p_policy: review.policyId,
    p_expected_updated_at: review.expectedUpdatedAt,
    p_evidence_ref: review.evidenceRef,
  });
  if (error !== null) {
    logger.error('policy_term_confirmation_failed', { code: error.code });
    return { ok: false, error: 'No se pudo guardar la confirmación. Intenta de nuevo.' };
  }
  if (!uuidSchema.safeParse(data).success)
    return {
      ok: false,
      error:
        'Recarga la ficha y revisa el número, las fechas y el estado de la póliza para confirmar.',
    };
  return { ok: true };
}
