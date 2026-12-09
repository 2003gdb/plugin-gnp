import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TENANT } from '@/lib/engine-portal/test-support/fixture';
import { readCrmSession } from './agenda-session';

const sdk = vi.hoisted(() => ({
  claims: vi.fn(),
  session: vi.fn(),
  agent: vi.fn(),
  connection: vi.fn(),
}));

vi.mock('server-only', () => ({}));
vi.mock('next/headers', () => ({
  cookies: () => Promise.resolve({ getAll: () => [], set: vi.fn() }),
}));
vi.mock('@supabase/ssr', () => ({
  createServerClient: () => ({
    auth: { getClaims: sdk.claims, getSession: sdk.session },
    from: (table: string) => ({
      select: () => ({
        eq: () => (table === 'agents' ? { single: sdk.agent } : { maybeSingle: sdk.connection }),
      }),
    }),
  }),
}));

const claims = { sub: TENANT, tenant_id: TENANT, app_role: 'agent_owner', aal: 'aal2' };
const fetcher = vi.fn<typeof fetch>();
const pending = {
  provider: 'kapso',
  status: 'pending',
  display_phone: null,
  phone_number_id: null,
};
const connected = { ...pending, status: 'connected', phone_number_id: 'synthetic-number' };

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://test-project.supabase.co');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'synthetic-publishable-key');
  vi.stubEnv('SUPABASE_SECRET_KEY', 'synthetic-server-secret');
  vi.stubEnv('APP_URL', 'http://127.0.0.1:4300');
  vi.stubEnv('PORTAL_BACKEND_URL', undefined);
  vi.stubEnv('PORTAL_REQUIRE_MFA', 'false');
  vi.stubGlobal('fetch', fetcher);
  sdk.claims.mockResolvedValue({ data: { claims }, error: null });
  sdk.agent.mockResolvedValue({ data: { id: TENANT, bot_enabled: true }, error: null });
  sdk.session.mockResolvedValue({
    data: { session: { access_token: 'synthetic-user-bearer' } },
    error: null,
  });
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('commercial CRM access', () => {
  it.each([null, pending])(
    'works without a bot despite engine claims and the default enabled flag (%j)',
    async (connection) => {
      sdk.connection.mockResolvedValue({ data: connection, error: null });

      expect(await readCrmSession()).toEqual({
        ok: true,
        value: {
          agentId: TENANT,
          hasBotEngine: false,
          engineSession: { ok: false, error: 'not_configured' },
        },
      });
      expect(sdk.claims).toHaveBeenCalledOnce();
      expect(sdk.session).not.toHaveBeenCalled();
      expect(fetcher).not.toHaveBeenCalled();
    },
  );

  it('works without access-token hook claims when the channel is absent', async () => {
    sdk.claims.mockResolvedValue({ data: { claims: { sub: TENANT, aal: 'aal1' } }, error: null });
    sdk.connection.mockResolvedValue({ data: pending, error: null });

    expect(await readCrmSession()).toMatchObject({
      ok: true,
      value: { agentId: TENANT, hasBotEngine: false },
    });
    expect(sdk.session).not.toHaveBeenCalled();
  });

  it.each([connected, { ...connected, status: 'disconnected' }])(
    'recognizes a configured channel even with the assistant disabled or backend absent (%j)',
    async (connection) => {
      sdk.agent.mockResolvedValue({ data: { id: TENANT, bot_enabled: false }, error: null });
      sdk.connection.mockResolvedValue({ data: connection, error: null });

      expect(await readCrmSession()).toMatchObject({
        ok: true,
        value: {
          hasBotEngine: true,
          engineSession: { ok: true, value: { tenantId: TENANT, actionsConfigured: false } },
        },
      });
      expect(sdk.session).toHaveBeenCalledOnce();
      expect(fetcher).not.toHaveBeenCalled();
    },
  );

  it('keeps commercial access and gates engine views behind AAL2 on a configured account', async () => {
    sdk.claims.mockResolvedValue({ data: { claims: { ...claims, aal: 'aal1' } }, error: null });
    sdk.connection.mockResolvedValue({ data: connected, error: null });

    const access = await readCrmSession();
    if (!access.ok || !access.value.engineSession.ok) throw new Error('Missing CRM session');
    expect(access.value.hasBotEngine).toBe(true);
    expect(await access.value.engineSession.value.client.catalog()).toEqual({
      ok: false,
      error: 'mfa',
    });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('keeps the verified commercial agent when the configured engine backend is unavailable', async () => {
    vi.stubEnv('PORTAL_BACKEND_URL', 'http://127.0.0.1:4301');
    sdk.connection.mockResolvedValue({ data: connected, error: null });
    fetcher.mockRejectedValue(new Error('Synthetic backend unavailable'));

    const access = await readCrmSession();
    if (!access.ok || !access.value.engineSession.ok) throw new Error('Missing CRM session');
    expect(access.value.agentId).toBe(TENANT);
    expect(await access.value.engineSession.value.client.catalog()).toEqual({
      ok: false,
      error: 'unavailable',
    });
  });

  it('rejects engine identity for a different tenant on a configured account', async () => {
    sdk.claims.mockResolvedValue({
      data: { claims: { ...claims, tenant_id: '0193b2c4-0000-7000-8000-000000008099' } },
      error: null,
    });
    sdk.connection.mockResolvedValue({ data: connected, error: null });

    expect(await readCrmSession()).toEqual({ ok: false, error: 'forbidden' });
  });
});
