import { readWhatsAppTemplates } from '@/lib/whatsapp/message-template';
import { notFound } from 'next/navigation';
import type { JSX } from 'react';
import { SettingsView } from '@/components/crm/settings-view';
import { loadPortfolioAccounts } from '@/lib/accounts/portfolio-accounts';
import { requireViewAs, viewedAgent, viewedConnection } from '@/lib/admin/view-as';
import { createAdminClient } from '@/lib/supabase/admin';

// The agent's Ajustes in "ver como": the stored WhatsApp status (no reconnect, no refresh against
// Kapso), and read-only access to the assistant setting and agent's name.
export default async function ViewAsSettingsPage({
  params,
}: PageProps<'/admin/ver/[agentId]/ajustes'>): Promise<JSX.Element> {
  const { agentId } = await params;
  const adminId = await requireViewAs(agentId);
  const [agent, connection] = await Promise.all([
    viewedAgent(adminId, agentId),
    viewedConnection(agentId),
  ]);
  if (agent === null) notFound();
  const accounts = await loadPortfolioAccounts(createAdminClient(), { ...agent, id: agentId });
  return (
    <SettingsView
      connection={connection}
      name={agent.name}
      accounts={accounts}
      currentUserId={null}
      viewAs={agentId}
      whatsappTemplates={readWhatsAppTemplates(agent.whatsapp_message_templates)}
      templateRevision={agent.whatsapp_templates_revision}
    />
  );
}
