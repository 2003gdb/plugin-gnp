'use server';

// The agent's public profile: what their page at /agente/<slug> shows.
import { revalidatePath } from 'next/cache';
import { getCurrentAgent } from '@/lib/auth';
import { profileSchema } from '@/lib/onboarding/profile';
import { slugCandidate } from '@/lib/onboarding/slug';
import { createClient } from '@/lib/supabase/server';
import { logger } from '@/platform/logger';
import type { ActionResult } from '@/types';

const SESSION_ERROR = 'Tu sesión terminó. Vuelve a entrar.';
const SAVE_ERROR = 'No se pudo guardar. Intenta de nuevo.';
const INVALID_DATA = 'Datos no válidos.';
const UNIQUE_VIOLATION = '23505';
// Agents who share a name get a counter in the address; ten of them is far beyond the pilot.
const SLUG_ATTEMPTS = 10;

interface Failure {
  ok: false;
  error: string;
}

function fail(error: string): Failure {
  return { ok: false, error };
}

/** Saves the profile and, the first time, gives the agent the address of their page. */
export async function saveAgentProfile(input: unknown): Promise<ActionResult<{ slug: string }>> {
  const parsed = profileSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? INVALID_DATA);
  const agent = await getCurrentAgent();
  if (agent === null) return fail(SESSION_ERROR);

  const profile = {
    description: parsed.data.description,
    public_email: parsed.data.publicEmail,
    city: parsed.data.city,
  };
  const supabase = await createClient();
  // An address already handed out never changes: the agent may have shared it.
  const firstAttempt = agent.slug === null ? 0 : SLUG_ATTEMPTS - 1;
  for (let attempt = firstAttempt; attempt < SLUG_ATTEMPTS; attempt += 1) {
    const slug = agent.slug ?? slugCandidate(agent.name, attempt);
    const { error } = await supabase
      .from('agents')
      .update({ ...profile, slug })
      .eq('id', agent.id);
    if (error === null) {
      revalidatePath('/bienvenida');
      revalidatePath('/ajustes');
      revalidatePath(`/agente/${slug}`);
      return { ok: true, data: { slug } };
    }
    if (error.code !== UNIQUE_VIOLATION) {
      logger.error('save_agent_profile_failed', { error });
      return fail(SAVE_ERROR);
    }
  }
  logger.error('save_agent_profile_failed', { reason: 'no_free_slug' });
  return fail(SAVE_ERROR);
}
