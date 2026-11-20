// Keeps whatsapp_connections.status true to life: Kapso disconnect events and a live check from Ajustes.
import 'server-only';
import { kapsoEnabled } from '@/lib/env';
import { createAdminClient } from '@/lib/supabase/admin';
import { logger } from '@/platform/logger';
import type { Database } from '@/types/database';
import type { ConnectionChange } from './connection-status';
import { getNumberConnection } from './kapso-api';

type ConnectionUpdate = Database['public']['Tables']['whatsapp_connections']['Update'];
type ConnectionStatus = Database['public']['Enums']['connection_status'];

/** Saves a status change for the numbers in it. Only Kapso numbers; test mode is never touched. */
export async function applyConnectionChange(change: ConnectionChange): Promise<void> {
  const patch: ConnectionUpdate =
    change.status === 'disconnected'
      ? {
          status: 'disconnected',
          status_reason: change.reason,
          disconnected_at: new Date().toISOString(),
        }
      : change.status === 'connected'
        ? { status: 'connected', status_reason: null, disconnected_at: null }
        : { status_reason: change.reason };
  const { error } = await createAdminClient()
    .from('whatsapp_connections')
    .update(patch)
    .in('phone_number_id', change.phoneNumberIds)
    .eq('provider', 'kapso');
  if (error !== null) throw new Error(`applyConnectionChange: ${error.message}`);
}

/**
 * Asks Kapso how the agent's number really is and fixes our status if it drifted (a missed webhook).
 * UNKNOWN or any error leaves the status alone. Kapso caches the answer for 3 minutes.
 */
export async function refreshConnectionHealth(agentId: string): Promise<void> {
  if (!kapsoEnabled()) return;
  try {
    const { data: conn, error } = await createAdminClient()
      .from('whatsapp_connections')
      .select('provider, status, phone_number_id')
      .eq('agent_id', agentId)
      .single();
    if (error !== null) throw new Error(error.message);
    const id = conn.phone_number_id;
    if (conn.provider !== 'kapso' || id === null || id === '' || conn.status === 'pending') return;

    const change = driftChange(conn.status, await getNumberConnection(id), id);
    if (change !== null) await applyConnectionChange(change);
  } catch (error) {
    logger.error('connection_health_refresh_failed', { agentId, error });
  }
}

/** The fix for a status that no longer matches what Kapso sees, or null when they agree. */
function driftChange(
  saved: ConnectionStatus,
  live: Awaited<ReturnType<typeof getNumberConnection>>,
  phoneNumberId: string,
): ConnectionChange | null {
  if (live === 'DISCONNECTED' && saved === 'connected')
    return { phoneNumberIds: [phoneNumberId], status: 'disconnected', reason: 'health_check' };
  if (live === 'CONNECTED' && saved === 'disconnected')
    return { phoneNumberIds: [phoneNumberId], status: 'connected', reason: null };
  return null;
}
