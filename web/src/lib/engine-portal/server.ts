import 'server-only';
import type { AppRole } from '@insurance-agent-platform/contracts';
import { portalRequiresMfa } from '@/platform/config/portal-mfa';
import { createClient } from '@/lib/supabase/server';
import { publicConfig } from '@/platform/config/public';
import { enginePortalConfig } from '@/platform/config/engine-portal';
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

/** getClaims verifies the token. getSession supplies that user's bearer, never a service role key. */
export async function enginePortalSession(): Promise<PortalResult<PortalSession>> {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  if (error !== null || data === null) return { ok: false, error: 'session' };
  const requireMfa = portalRequiresMfa();
  const identity = portalIdentity(data.claims, requireMfa);
  if (!identity.ok) return identity;
  const session = await supabase.auth.getSession();
  if (session.error !== null || session.data.session === null)
    return { ok: false, error: 'session' };
  const config = publicConfig();
  const backend = enginePortalConfig();
  return {
    ok: true,
    value: {
      ...identity.value,
      actionsConfigured: backend.backendUrl !== undefined,
      client: portalClient({
        requireMfa,
        supabaseUrl: config.supabaseUrl,
        publishableKey: config.supabasePublishableKey,
        accessToken: session.data.session.access_token,
        tenantId: identity.value.tenantId,
        ...backend,
      }),
    },
  };
}
