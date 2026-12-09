import { redirect } from 'next/navigation';
import type { JSX } from 'react';
import { ProfileStep } from '@/components/onboarding/profile-step';
import { ConnectStep, TryStep } from '@/components/onboarding/steps';
import { requireAgent } from '@/lib/auth';
import { nextOnboardingAction, ONBOARDING_COMPLETE_STEP } from '@/lib/onboarding/profile';
import { createClient } from '@/lib/supabase/server';
import { logger } from '@/platform/logger';
import { readTrialConnection } from '@/lib/whatsapp/trial-connection';

// The profile opens the CRM. WhatsApp setup and review are available when the agent chooses them.
export default async function BienvenidaPage({
  searchParams,
}: PageProps<'/bienvenida'>): Promise<JSX.Element> {
  const agent = await requireAgent();
  const action = nextOnboardingAction(agent);

  if (action === 'show_profile') return <ProfileStep name={agent.name} />;
  if (action === 'complete_and_redirect_crm') await markOnboarded(agent.id);

  const { paso } = await searchParams;
  if (paso === 'whatsapp') {
    const connection = await readTrialConnection(agent.id);
    return connection?.status === 'connected' ? (
      <TryStep connection={connection} />
    ) : (
      <ConnectStep />
    );
  }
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
