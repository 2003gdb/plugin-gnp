import { notFound } from 'next/navigation';
import type { JSX } from 'react';
import { AppShell } from '@/components/shell/app-shell';
import { engineSidebarStatus } from '@/components/shell/engine-status';
import { requireViewAs, viewedAgent, viewedConnection } from '@/lib/admin/view-as';
import { viewAsPortalSession } from '@/lib/admin/view-as-portal';
import { readAssistantSettings } from '@/lib/engine-portal/controls';

// "Ver como": the agent's portal exactly as the agent sees it (same menu, assistant status and pages),
// plus a way back to /admin at the top of the menu. Every page under it checks the admin again, since
// a layout does not guard the pages it wraps.
export default async function ViewAsLayout({
  children,
  params,
}: LayoutProps<'/admin/ver/[agentId]'>): Promise<JSX.Element> {
  const { agentId } = await params;
  const { id: adminId } = await requireViewAs(agentId);
  const [agent, connection, session] = await Promise.all([
    viewedAgent(adminId, agentId),
    viewedConnection(agentId),
    viewAsPortalSession(agentId),
  ]);
  if (agent === null) notFound();
  const settings = session.ok
    ? await readAssistantSettings(session.value.client, session.value.tenantId)
    : session;
  return (
    <AppShell
      name={agent.name}
      email={agent.email}
      status={engineSidebarStatus(
        settings.ok ? settings.value.assistant_enabled : null,
        connection,
      )}
      connection={connection}
      viewAs={agentId}
    >
      {children}
    </AppShell>
  );
}
