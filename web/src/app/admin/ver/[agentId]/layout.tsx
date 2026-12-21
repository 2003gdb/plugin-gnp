import { notFound } from 'next/navigation';
import type { JSX } from 'react';
import { AnalyticsIdentity } from '@/components/analytics/analytics-identity';
import { AppShell } from '@/components/shell/app-shell';
import { engineSidebarStatus } from '@/components/shell/engine-status';
import { requireViewAs, viewedAgent, viewedConnection } from '@/lib/admin/view-as';
import { viewAsPortalSession } from '@/lib/admin/view-as-portal';
import { readAssistantSettings } from '@/lib/engine-portal/controls';
import { hasConfiguredWhatsapp } from '@/lib/whatsapp/crm-status';

// "Ver como": the agent's portal exactly as the agent sees it (same menu, assistant status and pages),
// plus a way back to /admin at the top of the menu. Every page under it checks the admin again, since
// a layout does not guard the pages it wraps.
export default async function ViewAsLayout({
  children,
  params,
}: LayoutProps<'/admin/ver/[agentId]'>): Promise<JSX.Element> {
  const { agentId } = await params;
  const adminId = await requireViewAs(agentId);
  const [agent, connection] = await Promise.all([
    viewedAgent(adminId, agentId),
    viewedConnection(agentId),
  ]);
  if (agent === null) notFound();
  const configured = hasConfiguredWhatsapp(connection);
  const session = configured ? await viewAsPortalSession(agentId) : null;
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
      viewAs={agentId}
    >
      <AnalyticsIdentity actor="admin_view_as" userId={adminId} viewedAgentId={agentId} />
      {children}
    </AppShell>
  );
}
