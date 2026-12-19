import 'server-only';
import { cache } from 'react';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { logger } from '@/platform/logger';
import type { Agent } from '@/types';

/** Signed in user's id, or null. Cached per request; lets reads keyed by the agent start early. */
export const currentUserId = cache(async (): Promise<string | null> => {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims.sub;
  return userId === undefined || userId === '' ? null : userId;
});

/** Signed in agent row, or null. Cached per request. */
export const getCurrentAgent = cache(async (): Promise<Agent | null> => {
  const userId = await currentUserId();
  return userId === null ? null : readAgent(userId);
});

/** The signed in user's agent row (RLS), or null. For callers that already have the user id. */
export async function readAgent(userId: string): Promise<Agent | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.from('agents').select('*').eq('id', userId).single();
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
