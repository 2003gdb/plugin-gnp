import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';
import { logger } from '@/platform/logger';
import type { Database } from '@/types/database';

type Db = SupabaseClient<Database>;

/** PostgREST returns at most this many rows per request. */
const PAGE = 1000;

/**
 * Each client's number of economic dependents (Familia), for the whole portfolio: a small read that
 * needs no client ids, so it runs alongside the clients read. Contacts point to their group's main
 * person, a self reference PostgREST cannot embed without ambiguity. On a failed read the column just
 * shows "—".
 */
export async function loadDependentCounts(
  db: Db,
  agentId: string,
): Promise<ReadonlyMap<string, number> | null> {
  const counts = new Map<string, number>();
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await db
      .from('contacts')
      .select('group_main_id')
      .eq('agent_id', agentId)
      .eq('economic_dependent', true)
      .not('group_main_id', 'is', null)
      .order('id')
      .range(from, from + PAGE - 1);
    if (error !== null) {
      logger.error('dependents_count_failed', { code: error.code });
      return null;
    }
    for (const { group_main_id: main } of data) {
      counts.set(main, (counts.get(main) ?? 0) + 1);
    }
    if (data.length < PAGE) return counts;
  }
}

/** The rows with their dependents count, from `loadDependentCounts`. */
export function withDependents<T extends { id: string }>(
  rows: T[],
  counts: ReadonlyMap<string, number> | null,
): (T & { dependents?: number })[] {
  if (counts === null) return rows;
  return rows.map((row) => ({ ...row, dependents: counts.get(row.id) ?? 0 }));
}
