import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';
import { logger } from '@/platform/logger';
import { requestGenderize } from './remote-http';
import type { Gender } from './rules';

interface Cached {
  until: number;
  gender: Gender | null;
}

// These best-effort caches only avoid repeated provider calls. The database enforces
// quota across instances. Cache public first-name statistics without storing contact IDs.
const cache = new Map<string, Cached>();
const pending = new Map<string, Promise<Gender | null>>();
const MAX_ENTRIES = 512;
let retryAfter = 0;

async function lookup(agent: string, name: string, key: string): Promise<Gender | null> {
  const { data, error } = await createAdminClient()
    .rpc('claim_gender_suggestion', { p_agent: agent })
    .abortSignal(AbortSignal.timeout(2000));
  if (error !== null) {
    logger.warn('genderize_lookup_failed', { reason: 'quota_unavailable' });
    return null;
  }
  if (!data) return null;
  const result = await requestGenderize(name, key);
  if (!result.ok) {
    if (result.reason === 'rate_limited') retryAfter = Date.now() + 60_000;
    logger.warn('genderize_lookup_failed', { reason: result.reason });
    return null;
  }
  if (cache.size >= MAX_ENTRIES) {
    const oldest = cache.keys().next();
    if (oldest.done !== true) cache.delete(oldest.value);
  }
  cache.set(name, { until: Date.now() + 3_600_000, gender: result.gender });
  return result.gender;
}

export async function remoteSuggestion(
  agent: string,
  name: string,
  key: string,
): Promise<Gender | null> {
  const cached = cache.get(name);
  if (cached !== undefined && cached.until > Date.now()) return cached.gender;
  const id = agent + ':' + name;
  const ongoing = pending.get(id);
  if (ongoing !== undefined) return ongoing;
  if (retryAfter > Date.now() || pending.size >= MAX_ENTRIES) return null;
  const result = lookup(agent, name, key);
  pending.set(id, result);
  try {
    return await result;
  } finally {
    pending.delete(id);
  }
}
