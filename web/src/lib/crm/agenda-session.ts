import 'server-only';
import { cache } from 'react';
import { currentSession, getCurrentAgent, readAgent } from '@/lib/auth';
import { agendaPortalSession, enginePortalSession } from '@/lib/engine-portal/server';
import type { PortalSession } from '@/lib/engine-portal/server';
import type { PortalIssue, PortalResult } from '@/lib/engine-portal/result';
import { readOwnCrmConnection } from '@/lib/whatsapp/crm-connection';
import { hasConfiguredWhatsapp } from '@/lib/whatsapp/crm-status';
import { authorizeAgendaRead } from './agenda-access';

interface AgendaReader {
  readonly agentId: string;
  readonly session: PortalSession;
}

export interface CrmReader {
  readonly agentId: string;
  /** True when a WhatsApp connection is configured for the agent. */
  readonly hasBotEngine: boolean;
  /** Optional engine portal session; only queried when `hasBotEngine` is true. */
  readonly engineSession: PortalResult<PortalSession>;
}

/** Strict engine-backed agenda session (used by admin MFA checks and strict engine routes). */
export const readAgendaSession = cache(async (): Promise<PortalResult<AgendaReader>> => {
  const [agent, session] = await Promise.all([getCurrentAgent(), enginePortalSession()]);
  const access = authorizeAgendaRead(agent?.id ?? null, session);
  if (!access.ok) return access;
  if (!session.ok) return session;
  return { ok: true, value: { agentId: access.value, session: session.value } };
});

/** Commercial access follows the verified agent. A configured channel can add conversation data. */
export const readCrmSession = cache(async (): Promise<PortalResult<CrmReader>> => {
  const session = await currentSession();
  if (session === null) return { ok: false, error: 'session' };
  // The agent row and the WhatsApp connection are read together: both only need the portfolio id.
  const [agent, connection] = await Promise.all([
    readAgent(session.agentId),
    readOwnCrmConnection(session.agentId),
  ]);
  if (agent === null) return { ok: false, error: 'session' };
  const hasBotEngine = hasConfiguredWhatsapp(connection);
  const engineSession = hasBotEngine
    ? await agendaPortalSession()
    : ({ ok: false, error: 'not_configured' } as const);
  if (
    engineSession.ok &&
    (engineSession.value.role !== 'agent_owner' || engineSession.value.tenantId !== agent.id)
  ) {
    return { ok: false, error: 'forbidden' };
  }
  return {
    ok: true,
    value: {
      agentId: agent.id,
      hasBotEngine,
      engineSession,
    },
  };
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

export async function requireCrmReader(): Promise<CrmReader> {
  const access = await readCrmSession();
  if (!access.ok) throw new AgendaAccessError(access.error);
  return access.value;
}
