import type { JSX } from 'react';
import { CasePageView } from '@/components/crm/case-page';
import { requireViewAs } from '@/lib/admin/view-as';

// One of the agent's engine cases in "ver como", read only.
export default async function ViewAsCasePage({
  params,
}: PageProps<'/admin/ver/[agentId]/casos/[conversationId]'>): Promise<JSX.Element> {
  const { agentId, conversationId } = await params;
  await requireViewAs(agentId);
  return <CasePageView conversationId={conversationId} viewAs={agentId} />;
}
