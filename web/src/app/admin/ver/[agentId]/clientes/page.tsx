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
  viewedOpportunities,
} from '@/lib/admin/view-as';
import { loadAttentionInputs } from '@/lib/crm/attention-queue-data';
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
  // Started now so the carrier and portfolio reads overlap with the list reads below.
  const attentionInputs = loadAttentionInputs(agentId);
  attentionInputs.catch(() => undefined);
  const [agent, page, open, insurers, opportunities, attention] = await Promise.all([
    viewedAgent(adminId, agentId),
    query.attention === null
      ? viewedClients(agentId, query, 0)
      : Promise.resolve({ rows: [], more: false }),
    openId === null ? Promise.resolve(null) : viewedClient(adminId, agentId, openId),
    viewedInsurers(agentId),
    viewedOpportunities(agentId),
    viewedAttention(agentId, query.attention ?? 'todas'),
  ]);
  if (agent === null) notFound();
  const attentionQueue = await viewedAttentionQueue(agentId, attention, attentionInputs);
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
      opportunities={opportunities}
    />
  );
}
