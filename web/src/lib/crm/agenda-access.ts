import type { PortalResult } from '@/lib/engine-portal/result';
import type { AppRole } from '@insurance-agent-platform/contracts';
interface Identity {
  readonly tenantId: string;
  readonly role: AppRole;
}
/** Only the result of verified enginePortalSession is accepted here, never browser claims. */
export function authorizeAgendaRead(
  agentId: string | null,
  session: PortalResult<Identity>,
): PortalResult<string> {
  if (agentId === null) return { ok: false, error: 'session' };
  if (!session.ok) return session;
  if (session.value.role !== 'agent_owner' || session.value.tenantId !== agentId)
    return { ok: false, error: 'forbidden' };
  return { ok: true, value: agentId };
}
