import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { proxy } from './proxy';

const client = vi.hoisted(() => ({
  claims: vi.fn<() => Promise<{ data: { claims: Record<string, unknown> } | null }>>(),
  profile: vi.fn<() => Promise<{ data: { id: string } | null; error: object | null }>>(),
  refresh: false,
}));

// The external SDK is the boundary; the production proxy and configuration run unchanged.
vi.mock('@supabase/ssr', () => ({
  createServerClient: (
    _url: string,
    _key: string,
    options: {
      cookies: {
        setAll: (
          values: { name: string; value: string; options: { httpOnly: boolean } }[],
          headers: Record<string, string>,
        ) => void;
      };
    },
  ) => {
    if (client.refresh) {
      options.cookies.setAll(
        [{ name: 'refreshed-session', value: 'synthetic-session', options: { httpOnly: true } }],
        { 'cache-control': 'private, no-store' },
      );
    }
    return {
      auth: { getClaims: client.claims },
      from: () => ({ select: () => ({ eq: () => ({ maybeSingle: client.profile }) }) }),
    };
  },
}));

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://test-project.supabase.co');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'test-publishable-key');
  client.claims.mockResolvedValue({ data: { claims: { sub: 'synthetic-agent' } } });
  client.profile.mockResolvedValue({ data: { id: 'synthetic-agent' }, error: null });
  client.refresh = false;
});

afterEach(() => vi.unstubAllEnvs());

describe('portal authentication redirects', () => {
  it('leaves login accessible when a valid session has no agent profile, breaking the redirect loop', async () => {
    client.profile.mockResolvedValue({ data: null, error: null });
    const response = await proxy(new NextRequest('https://portal.example/entrar'));
    expect(response.status).toBe(200);
    expect(response.headers.get('location')).toBeNull();
  });

  it('leaves login accessible when the profile lookup fails', async () => {
    client.profile.mockResolvedValue({ data: null, error: { code: 'synthetic-error' } });
    const response = await proxy(new NextRequest('https://portal.example/entrar'));
    expect(response.headers.get('location')).toBeNull();
  });

  it('sends an authenticated agent with a profile from login to clients', async () => {
    const response = await proxy(new NextRequest('https://portal.example/entrar'));
    expect(response.headers.get('location')).toBe('https://portal.example/clientes');
  });

  it('sends an added account still on its temporary password to set its own first', async () => {
    client.claims.mockResolvedValue({
      data: {
        claims: {
          sub: 'member',
          tenant_id: 'synthetic-agent',
          app_metadata: { must_change_password: true },
        },
      },
    });
    const response = await proxy(new NextRequest('https://portal.example/clientes'));
    expect(response.headers.get('location')).toBe('https://portal.example/nueva-contrasena');
    const form = await proxy(new NextRequest('https://portal.example/nueva-contrasena'));
    expect(form.headers.get('location')).toBeNull();
  });

  it('keeps private routes protected without a session', async () => {
    client.claims.mockResolvedValue({ data: null });
    const response = await proxy(new NextRequest('https://portal.example/clientes'));
    expect(response.headers.get('location')).toBe('https://portal.example/entrar');
  });

  it('forwards analytics traffic to PostHog without a session or login redirect', async () => {
    client.claims.mockResolvedValue({ data: null });
    const response = await proxy(new NextRequest('https://portal.example/r9x/e/'));
    expect(response.headers.get('location')).toBeNull();
    expect(response.headers.get('x-middleware-rewrite')).toBe('https://us.i.posthog.com/e/');
  });

  it('opens the WhatsApp demo animation without a session', async () => {
    client.claims.mockResolvedValue({ data: null });
    const response = await proxy(new NextRequest('https://portal.example/demo'));
    expect(response.status).toBe(200);
    expect(response.headers.get('location')).toBeNull();
  });

  it('opens the CRM demo animation without a session', async () => {
    client.claims.mockResolvedValue({ data: null });
    const response = await proxy(new NextRequest('https://portal.example/demo/crm'));
    expect(response.status).toBe(200);
    expect(response.headers.get('location')).toBeNull();
  });

  it('does not reopen the retired public agent pages without a session', async () => {
    client.claims.mockResolvedValue({ data: null });
    const response = await proxy(new NextRequest('https://portal.example/agente/synthetic-agent'));
    expect(response.headers.get('location')).toBe('https://portal.example/entrar');
  });

  it('opens password recovery without a session', async () => {
    client.claims.mockResolvedValue({ data: null });
    const response = await proxy(new NextRequest('https://portal.example/recuperar'));
    expect(response.status).toBe(200);
    expect(response.headers.get('location')).toBeNull();
  });

  it('keeps /nueva-contrasena open for a signed-in recovery session', async () => {
    const response = await proxy(new NextRequest('https://portal.example/nueva-contrasena'));
    expect(response.status).toBe(200);
    expect(response.headers.get('location')).toBeNull();
  });

  it('preserves refreshed session cookies and cache protection on a redirect', async () => {
    client.refresh = true;
    const response = await proxy(new NextRequest('https://portal.example/entrar'));
    expect(response.cookies.get('refreshed-session')?.value).toBe('synthetic-session');
    expect(response.cookies.get('refreshed-session')?.httpOnly).toBe(true);
    expect(response.headers.get('cache-control')).toBe('private, no-store');
  });
});
