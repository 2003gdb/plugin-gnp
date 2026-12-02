import { redirect } from 'next/navigation';
import { requireViewAs } from '@/lib/admin/view-as';
import { listPaths } from '@/lib/crm/list-query';

// "Ver como" opens on the agent's clients, like the agent's own portal.
export default async function ViewAsHome({
  params,
}: PageProps<'/admin/ver/[agentId]'>): Promise<never> {
  const { agentId } = await params;
  await requireViewAs(agentId);
  redirect(listPaths(agentId).path);
}
