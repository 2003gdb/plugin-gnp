import 'server-only';
import type { AppRole } from '@insurance-agent-platform/contracts';
import { createClient } from '@/lib/supabase/server';
import { publicConfig } from '@/platform/config/public';
import { enginePortalConfig } from '@/platform/config/engine-portal';
import { logger } from '@/platform/logger';
import { portalClient } from './client';
import type { PortalClient } from './client';
import type { PortalResult } from './result';
import { portalIdentity } from './identity';

export interface PortalSession {
  readonly tenantId: string;
  readonly role: AppRole;
  readonly client: PortalClient;
  readonly actionsConfigured: boolean;
}

/** A malformed action destination cannot disable the separately authenticated Supabase reader. */
function availableBackend(): ReturnType<typeof enginePortalConfig> {
  try {
    return enginePortalConfig();
  } catch {
    // The raw setting may contain a mistakenly pasted credential; log only a fixed event.
    logger.error('portal_backend_config_invalid');
    return { backendUrl: undefined, bypassSecret: undefined };
  }
}

/** getClaims verifies the token. getSession supplies that user's bearer, never a service role key. */
export async function enginePortalSession(): Promise<PortalResult<PortalSession>> {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  if (error !== null || data === null) return { ok: false, error: 'session' };
  const identity = portalIdentity(data.claims);
  if (!identity.ok) return identity;
  const session = await supabase.auth.getSession();
  if (session.error !== null || session.data.session === null)
    return { ok: false, error: 'session' };
  const config = publicConfig();
  const backend = availableBackend();
  return {
    ok: true,
    value: {
      ...identity.value,
      actionsConfigured: backend.backendUrl !== undefined,
      client: portalClient({
        supabaseUrl: config.supabaseUrl,
        publishableKey: config.supabasePublishableKey,
        accessToken: session.data.session.access_token,
        tenantId: identity.value.tenantId,
        ...backend,
      }),
    },
  };
}
