import 'server-only';
import { cache } from 'react';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { readSessionClaims, type SessionClaims } from '@/lib/session-claims';
import { logger } from '@/platform/logger';
import type { Agent } from '@/types';

/** Signed in account and its portfolio, or null. Cached per request; lets reads start early. */
export const currentSession = cache(async (): Promise<SessionClaims | null> => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  return readSessionClaims(data?.claims);
});

/** Signed in agent row, or null. Cached per request. */
export const getCurrentAgent = cache(async (): Promise<Agent | null> => {
  const session = await currentSession();
  return session === null ? null : readAgent(session.agentId);
});

/** The portfolio's agent row (RLS), or null. For callers that already have the portfolio id. */
export async function readAgent(agentId: string): Promise<Agent | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.from('agents').select('*').eq('id', agentId).single();
  if (error !== null) {
    logger.error('get_current_agent_failed', { error });
    return null;
  }
  return data;
}

/** Same as getCurrentAgent but sends signed out visitors to /entrar. */
export async function requireAgent(): Promise<Agent> {
  const agent = await getCurrentAgent();
  if (agent === null) redirect('/entrar');
  return agent;
}
