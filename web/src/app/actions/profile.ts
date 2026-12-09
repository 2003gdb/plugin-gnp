'use server';

// Onboarding profile save: saves the agent's name and role and finishes onboarding straight into the CRM.
import { revalidatePath } from 'next/cache';
import { getCurrentAgent } from '@/lib/auth';
import { ONBOARDING_COMPLETE_STEP, profileSchema } from '@/lib/onboarding/profile';
import { slugCandidate } from '@/lib/onboarding/slug';
import { createClient } from '@/lib/supabase/server';
import { logger } from '@/platform/logger';
import type { ActionResult } from '@/types';

const SESSION_ERROR = 'Tu sesión terminó. Vuelve a entrar.';
const SAVE_ERROR = 'No se pudo guardar. Intenta de nuevo.';
const INVALID_DATA = 'Datos no válidos.';
const UNIQUE_VIOLATION = '23505';
// The slug only routes the Jotform bridge now. Agents who share a name get a counter.
const SLUG_ATTEMPTS = 10;

function fail(error: string): { ok: false; error: string } {
  return { ok: false, error };
}

/** Saves the profile and marks onboarding complete. A slug already handed out never changes. */
export async function saveAgentProfile(input: unknown): Promise<ActionResult> {
  const parsed = profileSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? INVALID_DATA);
  const agent = await getCurrentAgent();
  if (agent === null) return fail(SESSION_ERROR);

  const profile = {
    name: parsed.data.name,
    agent_type: parsed.data.agentType,
    onboarding_step: Math.max(agent.onboarding_step, ONBOARDING_COMPLETE_STEP),
  };
  const supabase = await createClient();
  const firstAttempt = agent.slug === null ? 0 : SLUG_ATTEMPTS - 1;
  for (let attempt = firstAttempt; attempt < SLUG_ATTEMPTS; attempt += 1) {
    const slug = agent.slug ?? slugCandidate(profile.name, attempt);
    const { error } = await supabase
      .from('agents')
      .update({ ...profile, slug })
      .eq('id', agent.id);
    if (error === null) {
      revalidatePath('/bienvenida');
      revalidatePath('/clientes');
      revalidatePath('/ajustes');
      return { ok: true };
    }
    if (error.code !== UNIQUE_VIOLATION) {
      logger.error('save_agent_profile_failed', { error });
      return fail(SAVE_ERROR);
    }
  }
  logger.error('save_agent_profile_failed', { reason: 'no_free_slug' });
  return fail(SAVE_ERROR);
}
