import { createBrowserClient } from '@supabase/ssr';
import type { SupabaseClient } from '@supabase/supabase-js';
import { publicConfig } from '@/platform/config/public';
import type { Database } from '@/types/database';

/** Supabase client for Client Components. Acts as the signed in agent (RLS applies). */
export function createClient(): SupabaseClient<Database> {
  const { supabaseUrl, supabasePublishableKey } = publicConfig();
  return createBrowserClient<Database>(supabaseUrl, supabasePublishableKey);
}
