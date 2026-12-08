import { redirect } from 'next/navigation';
import type { JSX } from 'react';
import { requireAgent } from '@/lib/auth';
import { AppShell } from '@/components/shell/app-shell';
import { createClient } from '@/lib/supabase/server';
import { engineSidebarStatus } from '@/components/shell/engine-status';
import { enginePortalSession } from '@/lib/engine-portal/server';
import { readAssistantSettings } from '@/lib/engine-portal/controls';
import { ONBOARDING_COMPLETE_STEP } from '@/lib/onboarding/profile';
import { logger } from '@/platform/logger';

// Shell for signed in agents who finished onboarding: menu on the left, the page in a white panel.
export default async function AppLayout({ children }: LayoutProps<'/'>): Promise<JSX.Element> {
  const agent = await requireAgent();
  if (agent.onboarding_step < ONBOARDING_COMPLETE_STEP) redirect('/bienvenida');

  const supabase = await createClient();
  const { data: connection, error } = await supabase
    .from('whatsapp_connections')
    .select('provider, status, display_phone')
    .eq('agent_id', agent.id)
    .maybeSingle();
  // The banner is a hint; never block the page on it.
  if (error !== null) logger.error('app_layout_connection_failed', { error });
  const session = await enginePortalSession();
  const settings = session.ok
    ? await readAssistantSettings(session.value.client, session.value.tenantId)
    : session;

  return (
    <AppShell
      name={agent.name}
      email={agent.email}
      status={engineSidebarStatus(
        settings.ok ? settings.value.assistant_enabled : null,
        error === null ? connection : null,
      )}
      connection={connection}
    >
      {children}
    </AppShell>
  );
}
