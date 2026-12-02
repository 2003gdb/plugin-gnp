import type { JSX } from 'react';
import { ReviewAssistant } from '@/components/review-assistant';
import { requireViewAs } from '@/lib/admin/view-as';
import { listPaths } from '@/lib/crm/list-query';

export default async function ViewAsProbarPage({
  params,
}: PageProps<'/admin/ver/[agentId]/probar'>): Promise<JSX.Element> {
  const { agentId } = await params;
  await requireViewAs(agentId);
  return <ReviewAssistant clientsHref={listPaths(agentId).path} />;
}
