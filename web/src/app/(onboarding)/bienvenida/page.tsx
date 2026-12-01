import { redirect } from 'next/navigation';
import type { JSX } from 'react';
import { requireAgent } from '@/lib/auth';
import { ProfileStep } from '@/components/onboarding/profile-step';
import { ConnectStep, GuideStep, TryStep } from '@/components/onboarding/steps';
import { syncKapsoConnection } from '@/lib/whatsapp/kapso-onboarding';
import { readTrialConnection } from '@/lib/whatsapp/trial-connection';

// Step 1 is the profile (name, agent or broker); 2 to 4 are in components/onboarding/steps.tsx.
export default async function BienvenidaPage({
  searchParams,
}: PageProps<'/bienvenida'>): Promise<JSX.Element> {
  const agent = await requireAgent();
  if (agent.onboarding_step >= 3) redirect('/clientes');

  if (agent.onboarding_step === 1) {
    if (agent.agent_type === null) return <ProfileStep name={agent.name} />;
    // Before the Facebook guide and the connect button: the agent may have finished Kapso's page without
    // coming back here (closed tab, session expired), or we connected a number for them.
    if (await syncKapsoConnection(agent)) redirect('/bienvenida');
    const { paso } = await searchParams;
    if (paso === 'guia') return <GuideStep agent={agent} />;
    return <ConnectStep />;
  }
  // Agents who were already past the connect step before the profile question still answer it once.
  if (agent.agent_type === null) return <ProfileStep name={agent.name} />;
  return <TryStep connection={await readTrialConnection(agent.id)} />;
}
