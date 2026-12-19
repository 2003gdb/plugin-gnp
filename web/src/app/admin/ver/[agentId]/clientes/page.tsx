import { readWhatsAppTemplates } from '@/lib/whatsapp/message-template';
import { notFound } from 'next/navigation';
import type { JSX } from 'react';
import { ClientsPageView } from '@/components/crm/clients-page';
import { isUuid } from '@/lib/admin/admins';
import {
  requireViewAs,
  viewedAgent,
  viewedAttention,
  viewedAttentionQueue,
  viewedClient,
  viewedClients,
  viewedInsurers,
} from '@/lib/admin/view-as';
import { panelTab, parseListQuery } from '@/lib/crm/list-query';

// The agent's clients page in "ver como": same tabs, filters, search, table and panel.
// People, cars, policies and groups can be edited; each change is recorded with the admin as author.
export default async function ViewAsClientsPage({
  params,
  searchParams,
}: PageProps<'/admin/ver/[agentId]/clientes'>): Promise<JSX.Element> {
  const { agentId } = await params;
  const adminId = await requireViewAs(agentId);
  const search = await searchParams;
  const query = parseListQuery(search);
  const cliente = search['cliente'];
  const openId = typeof cliente === 'string' && isUuid(cliente) ? cliente : null;
  const [agent, page, open, insurers, attention] = await Promise.all([
    viewedAgent(adminId, agentId),
    query.attention === null
      ? viewedClients(agentId, query, 0)
      : Promise.resolve({ rows: [], more: false }),
    openId === null ? Promise.resolve(null) : viewedClient(adminId, agentId, openId),
    viewedInsurers(agentId),
    viewedAttention(agentId, query.attention ?? 'todas'),
  ]);
  if (agent === null) notFound();
  const attentionQueue = await viewedAttentionQueue(agentId, attention);
  return (
    <ClientsPageView
      scope={`admin:${adminId}:${agentId}`}
      viewAs={agentId}
      whatsappTemplates={readWhatsAppTemplates(agent.whatsapp_message_templates)}
      query={query}
      page={page}
      attention={attention}
      attentionQueue={attentionQueue}
      open={open}
      tab={panelTab(query, search['tab'])}
      insurers={insurers}
    />
  );
}
