import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';
import { logger } from '@/platform/logger';
import type { Database } from '@/types/database';

type Db = SupabaseClient<Database>;

/**
 * Counts each client's economic dependents (Familia). A separate small read: contacts point to their
 * group's main person, a self reference PostgREST cannot embed without ambiguity. On a failed read
 * the column just shows "—".
 */
export async function withDependents<T extends { id: string }>(
  db: Db,
  agentId: string,
  rows: T[],
): Promise<(T & { dependents?: number })[]> {
  if (rows.length === 0) return rows;
  const { data, error } = await db
    .from('contacts')
    .select('group_main_id')
    .eq('agent_id', agentId)
    .eq('economic_dependent', true)
    .in(
      'group_main_id',
      rows.map((row) => row.id),
    );
  if (error !== null) {
    logger.error('dependents_count_failed', { code: error.code });
    return rows;
  }
  const counts = new Map<string, number>();
  for (const { group_main_id: main } of data) {
    if (main !== null) counts.set(main, (counts.get(main) ?? 0) + 1);
  }
  return rows.map((row) => ({ ...row, dependents: counts.get(row.id) ?? 0 }));
}
