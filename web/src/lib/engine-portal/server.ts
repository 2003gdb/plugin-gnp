import 'server-only';
import type { AppRole } from '@insurance-agent-platform/contracts';
import { createClient } from '@/lib/supabase/server';
import { publicConfig } from '@/platform/config/public';
import { enginePortalConfig } from '@/platform/config/engine-portal';
import { portalRequiresMfa } from '@/platform/config/portal-mfa';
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

const MFA_REQUIRED_CLIENT: PortalClient = {
  read: () => Promise.resolve({ ok: false, error: 'mfa' }),
  capture: () => Promise.resolve({ ok: false, error: 'mfa', definitive: true }),
  catalog: () => Promise.resolve({ ok: false, error: 'mfa' }),
  autoIntake: () => Promise.resolve({ ok: false, error: 'mfa' }),
  confirmedPolicyTerm: () => Promise.resolve({ ok: false, error: 'mfa' }),
};

async function authenticatedPortalSession(
  requireMfa: boolean,
): Promise<PortalResult<PortalSession>> {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  if (error !== null || data === null) return { ok: false, error: 'session' };
  const identity = portalIdentity(data.claims, requireMfa);
  if (!identity.ok) return identity;
  const session = await supabase.auth.getSession();
  if (session.error !== null || session.data.session === null)
    return { ok: false, error: 'session' };
  const config = publicConfig();
  const backend = availableBackend();
  const engineAccess = portalIdentity(data.claims).ok;
  return {
    ok: true,
    value: {
      ...identity.value,
      actionsConfigured: engineAccess && backend.backendUrl !== undefined,
      client: engineAccess
        ? portalClient({
            requireMfa: true,
            supabaseUrl: config.supabaseUrl,
            publishableKey: config.supabasePublishableKey,
            accessToken: session.data.session.access_token,
            tenantId: identity.value.tenantId,
            ...backend,
          })
        : MFA_REQUIRED_CLIENT,
    },
  };
}

/** Engine views and actions always require the verified user's AAL2 session. */
export function enginePortalSession(): Promise<PortalResult<PortalSession>> {
  return authenticatedPortalSession(true);
}

/** The pause applies only to the owner's legacy agenda, never to any engine port. */
export function agendaPortalSession(): Promise<PortalResult<PortalSession>> {
  return authenticatedPortalSession(portalRequiresMfa());
}
