import 'server-only';
import { createClient } from '@/lib/supabase/server';
import { logger } from '@/platform/logger';
import type { TrialConnection } from './trial-link';

/** The authenticated agent's connection under RLS; no provider lookup or provisioning. */
export async function readTrialConnection(agentId: string): Promise<TrialConnection | null> {
  const client = await createClient();
  const result = await client
    .from('whatsapp_connections')
    .select('provider, status, display_phone')
    .eq('agent_id', agentId)
    .maybeSingle();
  if (result.error !== null) {
    logger.error('trial_connection_read_failed');
    return null;
  }
  return result.data;
}
