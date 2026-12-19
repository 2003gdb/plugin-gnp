'use server';

import { readCrmSession } from '@/lib/crm/agenda-session';
import { remoteSuggestion } from '@/lib/crm/gender/remote';
import { normalizeGivenName, type Gender } from '@/lib/crm/gender/rules';
import { serverConfig } from '@/platform/config/server';
import { logger } from '@/platform/logger';

/** Optional suggestion in the agent's own CRM. Tenant and quota identity come from the session. */
export async function lookupGenderSuggestion(givenName: string): Promise<Gender | null> {
  const name = typeof givenName === 'string' ? normalizeGivenName(givenName) : null;
  if (name === null) return null;
  try {
    const key = serverConfig().genderizeApiKey;
    if (key === undefined) return null;
    const session = await readCrmSession();
    if (!session.ok) return null;
    return await remoteSuggestion(session.value.agentId, name, key);
  } catch {
    logger.warn('genderize_lookup_failed', { reason: 'unavailable' });
    return null;
  }
}
