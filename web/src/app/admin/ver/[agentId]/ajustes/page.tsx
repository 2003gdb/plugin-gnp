import { notFound } from 'next/navigation';
import type { JSX } from 'react';
import { SettingsView } from '@/components/crm/settings-view';
import {
  requireViewAs,
  viewedAgent,
  viewedConnection,
  viewedGnpSettings,
} from '@/lib/admin/view-as';
import { gnpFormValues } from '@/lib/crm/gnp-settings';

// The agent's Ajustes in "ver como": the stored WhatsApp status (no reconnect, no refresh against
// Kapso), the assistant setting read only, the agent's name read only and "Datos para GNP" editable.
export default async function ViewAsSettingsPage({
  params,
}: PageProps<'/admin/ver/[agentId]/ajustes'>): Promise<JSX.Element> {
  const { agentId } = await params;
  const adminId = await requireViewAs(agentId);
  const [agent, connection, gnp] = await Promise.all([
    viewedAgent(adminId, agentId),
    viewedConnection(agentId),
    viewedGnpSettings(agentId),
  ]);
  if (agent === null) notFound();
  return (
    <SettingsView
      connection={connection}
      gnp={gnpFormValues(gnp)}
      name={agent.name}
      viewAs={agentId}
    />
  );
}
