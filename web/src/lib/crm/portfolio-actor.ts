import 'server-only';

// The signed-in agent acts for their own account. In "ver como", named admins can read and
// owners can also write.
import { currentAdmin, isUuid } from '@/lib/admin/admins';
import { readAgendaSession } from '@/lib/crm/agenda-session';

export async function actorFor(
  agentId: string | undefined,
  operation: 'read' | 'write',
): Promise<{ agent: string; actor: string } | null> {
  if (agentId === undefined) {
    const session = await readAgendaSession();
    return session.ok ? { agent: session.value.agentId, actor: session.value.agentId } : null;
  }
  if (!isUuid(agentId)) return null;
  const admin = await currentAdmin();
  return admin !== null && (admin.role === 'owner' || operation === 'read')
    ? { agent: agentId, actor: admin.id }
    : null;
}
