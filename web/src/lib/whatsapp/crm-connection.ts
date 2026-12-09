import 'server-only';
import { cache } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/server';
import { logger } from '@/platform/logger';
import type { Database } from '@/types/database';
import type { StoredWhatsappConnection } from './crm-status';

export async function readCrmConnection(
  db: SupabaseClient<Database>,
  agentId: string,
): Promise<StoredWhatsappConnection> {
  const { data, error } = await db
    .from('whatsapp_connections')
    .select('provider, status, display_phone, phone_number_id')
    .eq('agent_id', agentId)
    .maybeSingle();
  if (error !== null) {
    logger.error('crm_connection_read_failed', { code: error.code });
    return null;
  }
  return data;
}

export const readOwnCrmConnection = cache(
  async (agentId: string): Promise<StoredWhatsappConnection> =>
    readCrmConnection(await createClient(), agentId),
);
