import { redirect } from 'next/navigation';
import type { JSX } from 'react';
import { ProfileStep } from '@/components/onboarding/profile-step';
import { requireAgent } from '@/lib/auth';
import { nextOnboardingAction, ONBOARDING_COMPLETE_STEP } from '@/lib/onboarding/profile';
import { createClient } from '@/lib/supabase/server';
import { logger } from '@/platform/logger';

// Simplified onboarding: once the agent saves their profile (name and role), they go straight to the CRM.
export default async function BienvenidaPage(): Promise<JSX.Element> {
  const agent = await requireAgent();
  const action = nextOnboardingAction(agent);

  if (action === 'redirect_crm') redirect('/clientes');
  if (action === 'show_profile') return <ProfileStep name={agent.name} />;

  await markOnboarded(agent.id);
  redirect('/clientes');
}

async function markOnboarded(agentId: string): Promise<void> {
  const supabase = await createClient();
  const { error } = await supabase
    .from('agents')
    .update({ onboarding_step: ONBOARDING_COMPLETE_STEP })
    .eq('id', agentId);
  if (error !== null) {
    logger.error('finish_onboarding_failed', { error });
    throw new Error('No pudimos guardar. Intenta de nuevo.');
  }
}
