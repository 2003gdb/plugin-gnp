import 'server-only';

// Who acts on a client's portfolio and for which agent: the signed-in agent, or an admin acting for
// agentId ("ver como"). Shared by the portfolio and profile server actions.
import { currentAdmin, isUuid } from '@/lib/admin/admins';
import { readAgendaSession } from '@/lib/crm/agenda-session';

export async function actorFor(
  agentId: string | undefined,
): Promise<{ agent: string; actor: string } | null> {
  if (agentId === undefined) {
    const session = await readAgendaSession();
    return session.ok ? { agent: session.value.agentId, actor: session.value.agentId } : null;
  }
  if (!isUuid(agentId)) return null;
  const admin = await currentAdmin();
  return admin === null ? null : { agent: agentId, actor: admin.id };
}
