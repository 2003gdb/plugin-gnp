import 'server-only';
import { cache } from 'react';
import { getCurrentAgent } from '@/lib/auth';
import { enginePortalSession } from '@/lib/engine-portal/server';
import type { PortalSession } from '@/lib/engine-portal/server';
import type { PortalIssue, PortalResult } from '@/lib/engine-portal/result';
import { authorizeAgendaRead } from './agenda-access';
interface AgendaReader {
  readonly agentId: string;
  readonly session: PortalSession;
}
export const readAgendaSession = cache(async (): Promise<PortalResult<AgendaReader>> => {
  const [agent, session] = await Promise.all([getCurrentAgent(), enginePortalSession()]);
  const access = authorizeAgendaRead(agent?.id ?? null, session);
  if (!access.ok) return access;
  if (!session.ok) return session;
  return { ok: true, value: { agentId: access.value, session: session.value } };
});
export class AgendaAccessError extends Error {
  readonly issue: PortalIssue;
  constructor(issue: PortalIssue) {
    super('Agenda access denied');
    this.issue = issue;
  }
}
export async function requireAgendaReader(): Promise<AgendaReader> {
  const access = await readAgendaSession();
  if (!access.ok) throw new AgendaAccessError(access.error);
  return access.value;
}
