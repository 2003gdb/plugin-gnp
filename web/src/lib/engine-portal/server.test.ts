import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadCaseWorkspace } from '@/app/actions/case-file';
import { changeEngineAssistant, sendCaseControl } from '@/app/actions/case-controls';
import { agendaPortalSession, enginePortalSession } from './server';
import { ACTION, CONVERSATION, TENANT, fixtureCatalog, fixtureRows } from './test-support/fixture';

const sdk = vi.hoisted(() => ({
  claims: vi.fn<() => Promise<{ data: { claims: unknown } | null; error: unknown }>>(),
  session: vi.fn<
    () => Promise<{
      data: { session: { access_token: string } | null };
      error: unknown;
    }>
  >(),
}));

// Only framework/SDK/HTTP boundaries are fake; session, claims, actions and portal client are real.
vi.mock('server-only', () => ({}));
vi.mock('next/headers', () => ({
  cookies: () => Promise.resolve({ getAll: () => [], set: () => undefined }),
}));
vi.mock('@supabase/ssr', () => ({
  createServerClient: () => ({ auth: { getClaims: sdk.claims, getSession: sdk.session } }),
}));

const fetcher = vi.fn<typeof fetch>();
const verified = { sub: TENANT, tenant_id: TENANT, app_role: 'agent_owner', aal: 'aal2' };

function requestUrl(input: Parameters<typeof fetch>[0]): URL {
  return new URL(input instanceof Request ? input.url : input);
}

function responseFor(input: Parameters<typeof fetch>[0]): Response {
  const url = requestUrl(input);
  if (url.pathname === '/portal/v1/capture-fields') return Response.json(fixtureCatalog);
  if (url.pathname === '/portal/v1/actions')
    return Response.json({ action_id: ACTION, status: 'pending' }, { status: 202 });
  const rows = Object.entries(fixtureRows()).find(([view]) => url.pathname.endsWith(`/${view}`));
  return Response.json(url.searchParams.get('offset') === '0' ? (rows?.[1] ?? []) : []);
}

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://test-project.supabase.co');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'synthetic-publishable-key');
  vi.stubEnv('SUPABASE_SECRET_KEY', 'synthetic-server-secret');
  vi.stubEnv('APP_URL', 'http://127.0.0.1:4300');
  vi.stubEnv('PORTAL_REQUIRE_MFA', 'true');
  vi.stubEnv('PORTAL_BACKEND_URL', 'http://127.0.0.1:4301');
  vi.stubEnv('PORTAL_BACKEND_BYPASS_SECRET', 'synthetic-backend-bypass');
  sdk.claims.mockReset().mockResolvedValue({ data: { claims: verified }, error: null });
  sdk.session.mockReset().mockResolvedValue({
    data: { session: { access_token: 'synthetic-user-bearer' } },
    error: null,
  });
  fetcher.mockReset().mockImplementation((input) => Promise.resolve(responseFor(input)));
  vi.stubGlobal('fetch', fetcher);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('CRM-01 · verified session composes with the real portal and server actions', () => {
  it.each([
    [{ ...verified, aal: 'aal1' }, 'mfa'],
    [{ sub: TENANT, aal: 'aal2' }, 'forbidden'],
    [{ ...verified, tenant_id: 'invalid' }, 'forbidden'],
    [{ ...verified, app_role: 'invented_admin' }, 'forbidden'],
  ])(
    'denies invalid engine identity %j before retrieving a bearer or reading a case',
    async (claims, error) => {
      sdk.claims.mockResolvedValue({ data: { claims }, error: null });
      expect(await loadCaseWorkspace(CONVERSATION)).toEqual({ ok: false, error });
      expect(sdk.session).not.toHaveBeenCalled();
      expect(fetcher).not.toHaveBeenCalled();
    },
  );

  it.each([undefined, 'false', 'true'])(
    'requires MFA for engine files independently of the legacy agenda setting (%s)',
    async (setting) => {
      vi.stubEnv('PORTAL_REQUIRE_MFA', setting);
      sdk.claims.mockResolvedValue({ data: { claims: { ...verified, aal: 'aal1' } }, error: null });
      expect(await enginePortalSession()).toEqual({ ok: false, error: 'mfa' });
      expect(await loadCaseWorkspace(CONVERSATION)).toEqual({ ok: false, error: 'mfa' });
      expect(sdk.session).not.toHaveBeenCalled();
      expect(fetcher).not.toHaveBeenCalled();
    },
  );

  it('keeps AUTO intake behind AAL2 when the legacy agenda accepts AAL1', async () => {
    vi.stubEnv('PORTAL_REQUIRE_MFA', 'false');
    sdk.claims.mockResolvedValue({ data: { claims: { ...verified, aal: 'aal1' } }, error: null });
    const result = await agendaPortalSession();
    if (!result.ok) throw new Error('missing agenda session');

    expect(await result.value.client.autoIntake(CONVERSATION)).toEqual({ ok: false, error: 'mfa' });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('denies a failed verified-claims request before reading the cookie session', async () => {
    sdk.claims.mockResolvedValue({ data: null, error: { code: 'synthetic-error' } });
    expect(await enginePortalSession()).toEqual({ ok: false, error: 'session' });
    expect(sdk.session).not.toHaveBeenCalled();
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('denies a missing or failed bearer session without calling the backend', async () => {
    for (const error of [null, { code: 'synthetic-error' }]) {
      sdk.session.mockResolvedValue({ data: { session: null }, error });
      expect(await enginePortalSession()).toEqual({ ok: false, error: 'session' });
    }
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('reads the case/catalog with the verified tenant and only the user bearer/publishable key', async () => {
    const result = await loadCaseWorkspace(CONVERSATION);
    expect(result.ok && result.value.file.status.conversation_id).toBe(CONVERSATION);
    expect(result.ok && result.value.canEdit).toBe(true);
    expect(result.ok && result.value.canControl).toBe(true);
    for (const [input, init] of fetcher.mock.calls) {
      const url = requestUrl(input);
      const headers = new Headers(init?.headers);
      expect(headers.get('Authorization')).toBe('Bearer synthetic-user-bearer');
      expect(headers.get('apikey')).not.toBe('synthetic-server-secret');
      expect(url.toString()).not.toContain('synthetic-user-bearer');
      if (url.pathname.startsWith('/rest/')) {
        expect(url.searchParams.get('tenant_id')).toBe(`eq.${TENANT}`);
        expect(headers.get('apikey')).toBe('synthetic-publishable-key');
        expect(headers.get('Accept-Profile')).toBe('portal_api');
      }
    }
    expect(JSON.stringify(result)).not.toContain('synthetic-user-bearer');
    expect(JSON.stringify(result)).not.toContain('synthetic-server-secret');
  });

  it('keeps the case readable but every capability disabled when the backend is unconfigured', async () => {
    vi.stubEnv('PORTAL_BACKEND_URL', '');
    const result = await loadCaseWorkspace(CONVERSATION);
    expect(result.ok && result.value.canEdit).toBe(false);
    expect(result.ok && result.value.canControl).toBe(false);
    expect(result.ok && result.value.file.catalog).toEqual({ ok: false, error: 'not_configured' });
    expect(
      fetcher.mock.calls.every(([url]) => requestUrl(url).pathname.startsWith('/rest/v1/')),
    ).toBe(true);
  });

  it.each(['not-a-backend-origin', 'https://engine.example/portal/v1', 'http://engine.example'])(
    'keeps authenticated case reads isolated from an invalid backend origin %s',
    async (backendUrl) => {
      vi.stubEnv('PORTAL_BACKEND_URL', backendUrl);
      const result = await loadCaseWorkspace(CONVERSATION);
      expect(result.ok && result.value.file.status.conversation_id).toBe(CONVERSATION);
      expect(result.ok && result.value.canEdit).toBe(false);
      expect(result.ok && result.value.canControl).toBe(false);
      expect(result.ok && result.value.file.catalog).toEqual({
        ok: false,
        error: 'not_configured',
      });
      expect(
        await sendCaseControl({
          kind: 'pause_assistant',
          action_id: ACTION,
          conversation_id: CONVERSATION,
        }),
      ).toEqual({ ok: false, error: 'not_configured', definitive: true });
      expect(fetcher.mock.calls.length).toBeGreaterThan(0);
      expect(
        fetcher.mock.calls.every(([url]) => requestUrl(url).pathname.startsWith('/rest/v1/')),
      ).toBe(true);
      expect(JSON.stringify(result)).not.toContain('synthetic-backend-bypass');
    },
  );

  it('rejects an operator changing global settings before any legacy/provider side effect', async () => {
    sdk.claims.mockResolvedValue({
      data: { claims: { ...verified, app_role: 'inbox_operator' } },
      error: null,
    });
    expect(
      await changeEngineAssistant({
        kind: 'set_assistant_enabled',
        action_id: ACTION,
        enabled: true,
      }),
    ).toEqual({ ok: false, error: 'forbidden', definitive: true });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('sends manual control only to the backend action endpoint with the same action id', async () => {
    const action = { kind: 'pause_assistant', action_id: ACTION, conversation_id: CONVERSATION };
    expect(await sendCaseControl(action)).toEqual({
      ok: true,
      value: { action_id: ACTION, status: 'pending' },
    });
    const posts = fetcher.mock.calls.filter(([, init]) => init?.method === 'POST');
    expect(posts).toHaveLength(1);
    const post = posts[0];
    if (post === undefined) throw new Error('missing backend action');
    expect(requestUrl(post[0]).href).toBe('http://127.0.0.1:4301/portal/v1/actions');
    expect(post[1]?.body).toBe(JSON.stringify(action));
    expect(new Headers(post[1]?.headers).get('Authorization')).toBe('Bearer synthetic-user-bearer');
  });
});
