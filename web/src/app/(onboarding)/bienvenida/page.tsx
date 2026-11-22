import { redirect } from 'next/navigation';
import type { JSX } from 'react';
import { requireAgent } from '@/lib/auth';
import { appUrl } from '@/lib/env';
import { ProfileWizard } from '@/components/onboarding/profile-wizard';
import { ConnectStep, GuideStep, ProfileDone, TryStep } from '@/components/onboarding/steps';
import { syncKapsoConnection } from '@/lib/whatsapp/kapso-onboarding';

// Steps 1 to 3 are the profile wizard; 4 to 7 are in components/onboarding/steps.tsx.
export default async function BienvenidaPage({
  searchParams,
}: PageProps<'/bienvenida'>): Promise<JSX.Element> {
  const agent = await requireAgent();
  if (agent.onboarding_step >= 3) redirect('/clientes');

  if (agent.onboarding_step === 1) {
    // No page yet: the agent tells us about themselves first.
    if (agent.slug === null) return <ProfileWizard email={agent.email} />;
    const { pagina, paso } = await searchParams;
    if (pagina === 'lista') return <ProfileDone name={agent.name} />;
    // Before the Facebook guide and the connect button: the agent may have finished Kapso's page without
    // coming back here (closed tab, session expired), or we connected a number for them.
    if (await syncKapsoConnection(agent)) redirect('/bienvenida');
    if (paso === 'guia') return <GuideStep agent={agent} />;
    return <ConnectStep pageUrl={`${appUrl()}/agente/${agent.slug}`} />;
  }
  return <TryStep />;
}
