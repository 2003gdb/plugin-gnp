import { redirect } from 'next/navigation';
import type { JSX } from 'react';
import { requireAgent } from '@/lib/auth';
import { AnalyticsIdentity } from '@/components/analytics/analytics-identity';
import { AppShell } from '@/components/shell/app-shell';
import { readOwnCrmConnection } from '@/lib/whatsapp/crm-connection';
import { hasConfiguredWhatsapp } from '@/lib/whatsapp/crm-status';
import { engineSidebarStatus } from '@/components/shell/engine-status';
import { enginePortalSession } from '@/lib/engine-portal/server';
import { readAssistantSettings } from '@/lib/engine-portal/controls';
import { ONBOARDING_COMPLETE_STEP } from '@/lib/onboarding/profile';

// Shell for signed in agents who finished onboarding: menu on the left, the page in a white panel.
export default async function AppLayout({ children }: LayoutProps<'/'>): Promise<JSX.Element> {
  const agent = await requireAgent();
  if (agent.onboarding_step < ONBOARDING_COMPLETE_STEP) redirect('/bienvenida');

  const connection = await readOwnCrmConnection(agent.id);
  const configured = hasConfiguredWhatsapp(connection);
  const session = configured ? await enginePortalSession() : null;
  const settings =
    session?.ok === true
      ? await readAssistantSettings(session.value.client, session.value.tenantId)
      : null;

  return (
    <AppShell
      name={agent.name}
      email={agent.email}
      status={
        configured
          ? engineSidebarStatus(
              settings?.ok === true ? settings.value.assistant_enabled : null,
              connection,
            )
          : null
      }
      connection={connection}
    >
      <AnalyticsIdentity actor="agent" userId={agent.id} email={agent.email} name={agent.name} />
      {children}
    </AppShell>
  );
}
