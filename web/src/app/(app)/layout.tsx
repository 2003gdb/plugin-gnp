import { redirect } from 'next/navigation';
import type { JSX } from 'react';
import { requireAgent } from '@/lib/auth';
import { ConnectionBanner } from '@/components/crm/connection-banner';
import { Sidebar } from '@/components/shell/sidebar';
import { createClient } from '@/lib/supabase/server';
import { engineSidebarStatus } from '@/components/shell/engine-status';
import { enginePortalSession } from '@/lib/engine-portal/server';
import { readAssistantSettings } from '@/lib/engine-portal/controls';
import { logger } from '@/platform/logger';

// Shell for signed in agents who finished onboarding: menu on the left, the page in a white panel.
export default async function AppLayout({ children }: LayoutProps<'/'>): Promise<JSX.Element> {
  const agent = await requireAgent();
  if (agent.onboarding_step < 3) redirect('/bienvenida');

  const supabase = await createClient();
  const { data: connection, error } = await supabase
    .from('whatsapp_connections')
    .select('provider, status, status_reason, display_phone')
    .eq('agent_id', agent.id)
    .maybeSingle();
  // The banner is a hint; never block the page on it.
  if (error !== null) logger.error('app_layout_connection_failed', { error });
  const session = await enginePortalSession();
  const settings = session.ok
    ? await readAssistantSettings(session.value.client, session.value.tenantId)
    : session;
  const disconnected = connection?.provider === 'kapso' && connection.status === 'disconnected';

  return (
    <div className="flex min-h-dvh flex-col md:h-dvh md:flex-row">
      <Sidebar
        name={agent.name}
        email={agent.email}
        status={engineSidebarStatus(
          settings.ok ? settings.value.assistant_enabled : null,
          error === null ? connection : null,
        )}
      />
      <div className="flex min-w-0 flex-1 flex-col md:py-2 md:pr-2">
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-white md:rounded-xl md:border md:border-neutral-200/80 md:shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
          {disconnected ? <ConnectionBanner reason={connection.status_reason} /> : null}
          <main className="relative min-h-0 flex-1 overflow-y-auto">{children}</main>
        </div>
      </div>
    </div>
  );
}
