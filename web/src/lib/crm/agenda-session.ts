import 'server-only';
import { cache } from 'react';
import { getCurrentAgent } from '@/lib/auth';
import { enginePortalSession } from '@/lib/engine-portal/server';
import type { PortalSession } from '@/lib/engine-portal/server';
import type { PortalIssue, PortalResult } from '@/lib/engine-portal/result';
import { createClient } from '@/lib/supabase/server';
import { authorizeAgendaRead } from './agenda-access';

interface AgendaReader {
  readonly agentId: string;
  readonly session: PortalSession;
}

export interface CrmReader {
  readonly agentId: string;
  /** True when the agent has a connected WhatsApp bot or active engine tenant session. */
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

async function hasConnectedWhatsapp(agentId: string): Promise<boolean> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('whatsapp_connections')
    .select('status')
    .eq('agent_id', agentId)
    .maybeSingle();
  return error === null && data?.status === 'connected';
}

/**
 * Option A CRM session: authorizes via Supabase `getCurrentAgent()` so CRM-only agents
 * (without a linked WhatsApp bot tenant or engine claims) are never blocked.
 * Bot engine session is treated as optional enrichment (`hasBotEngine`).
 */
export const readCrmSession = cache(async (): Promise<PortalResult<CrmReader>> => {
  const [agent, engineSession] = await Promise.all([getCurrentAgent(), enginePortalSession()]);
  if (agent === null) return { ok: false, error: 'session' };
  if (
    engineSession.ok &&
    (engineSession.value.role !== 'agent_owner' || engineSession.value.tenantId !== agent.id)
  ) {
    return { ok: false, error: 'forbidden' };
  }
  const hasBotEngine =
    engineSession.ok || agent.bot_enabled || (await hasConnectedWhatsapp(agent.id));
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
