import 'server-only';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';
import { supabaseSecretKey, supabaseUrl } from '@/lib/env';

/**
 * Service client that bypasses RLS. Only for webhooks and the message pipeline,
 * which act for an agent that is not the signed in user. Always filter by agent_id.
 */
export function createAdminClient(): SupabaseClient<Database> {
  return createClient<Database>(supabaseUrl(), supabaseSecretKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
