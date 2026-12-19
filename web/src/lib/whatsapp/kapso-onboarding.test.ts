import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Agent } from '@/types';
import { assertCentralNumberWebhook } from './kapso-api';
import { completeKapsoConnection, syncKapsoConnection } from './kapso-onboarding';

const sdk = vi.hoisted(() => ({
  updates: vi.fn(),
  connection: {
    kapso_customer_id: 'synthetic-customer',
    status: 'pending',
    phone_number_id: '123',
  },
}));
vi.mock('server-only', () => ({}));
vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    from: (table: string) => ({
      select: () => ({
        eq: () => ({
          single: () => Promise.resolve({ data: { ...sdk.connection }, error: null }),
          neq: () => ({ maybeSingle: () => Promise.resolve({ data: null, error: null }) }),
        }),
      }),
      update: (patch: unknown) => ({
        eq: () => {
          sdk.updates(table, patch);
          return Promise.resolve({ error: null });
        },
      }),
    }),
  }),
}));

const agent: Agent = {
  id: '0193b2c4-0000-7000-8000-000000008001',
  name: 'Agente sintético',
  email: 'synthetic@example.invalid',
  agent_type: 'agente',
  onboarding_step: 3,
  bot_enabled: true,
  city: null,
  created_at: '2026-11-29T00:00:00Z',
  description: null,
  public_email: null,
  slug: null,
  whatsapp_interest_at: null,
  whatsapp_message_template: null,
  whatsapp_message_templates: [],
  whatsapp_templates_revision: 0,
};
const target = 'https://engine.example/webhooks/kapso';
const hook = {
  id: 'synthetic-hook',
  phone_number_id: '123',
  kind: 'meta',
  active: true,
  url: target,
};
const fetcher = vi.fn<typeof fetch>();

beforeEach(() => {
  sdk.updates.mockClear();
  sdk.connection.status = 'pending';
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://test-project.supabase.co');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'synthetic-public-key');
  vi.stubEnv('SUPABASE_SECRET_KEY', 'synthetic-server-secret');
  vi.stubEnv('APP_URL', 'https://portal.example');
  vi.stubEnv('KAPSO_API_KEY', 'synthetic-kapso-key');
  vi.stubEnv('KAPSO_WEBHOOK_SECRET', 'synthetic-webhook-secret');
  vi.stubEnv('PORTAL_BACKEND_URL', 'https://engine.example');
  fetcher.mockReset().mockImplementation((input) => {
    const url = new URL(input instanceof Request ? input.url : input);
    const data = url.pathname.endsWith('/webhooks')
      ? { data: [hook], meta: { page: 1, total_pages: 1 } }
      : { data: [{ phone_number_id: '123', display_phone_number: '+15550000000' }] };
    return Promise.resolve(Response.json(data));
  });
  vi.stubGlobal('fetch', fetcher);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('CRM-01 · onboarding preserves the pre-provisioned central receiver', () => {
  it('checks an existing Meta destination without creating or overwriting any webhook', async () => {
    expect(await completeKapsoConnection(agent, '123')).toBe('+15550000000');
    expect(fetcher.mock.calls.every(([, init]) => init?.method === 'GET')).toBe(true);
    expect(sdk.updates).toHaveBeenCalledTimes(1);
    expect(sdk.updates.mock.calls[0]?.[0]).toBe('whatsapp_connections');
  });

  it.each([
    [],
    [{ ...hook, kind: 'kapso' }],
    [{ ...hook, active: false }],
    [{ ...hook, url: `${target}?another=destination` }],
    [hook, { ...hook, id: 'duplicate-target' }],
    [
      hook,
      { ...hook, id: 'legacy', kind: 'kapso', url: 'https://portal.example/api/kapso/webhook' },
    ],
    [{ ...hook, phone_number_id: 'another-number' }],
  ])('does not change a conflicting, missing or mismatched receiver: %j', async (...hooks) => {
    fetcher.mockResolvedValue(Response.json({ data: hooks, meta: { page: 1, total_pages: 1 } }));
    await expect(assertCentralNumberWebhook('123', target)).rejects.toMatchObject({
      code: 'central_receiver_not_ready',
    });
    expect(fetcher.mock.calls.every(([, init]) => init?.method === 'GET')).toBe(true);
    expect(sdk.updates).not.toHaveBeenCalled();
  });

  it('does not require a provider-exposed signing secret and leaves an inactive predecessor untouched', async () => {
    fetcher.mockResolvedValue(
      Response.json({
        data: [
          hook,
          { ...hook, id: 'old', active: false, kind: 'kapso', url: 'https://old.example/webhook' },
        ],
        meta: { page: 1, total_pages: 1 },
      }),
    );
    await expect(assertCentralNumberWebhook('123', target)).resolves.toBeUndefined();
    expect(fetcher.mock.calls.every(([, init]) => init?.method === 'GET')).toBe(true);
  });

  it('checks the complete unfiltered inventory and rejects an active receiver on page two', async () => {
    fetcher.mockImplementation((input) => {
      const url = new URL(input instanceof Request ? input.url : input);
      const page = Number(url.searchParams.get('page'));
      expect(url.searchParams.has('url_contains')).toBe(false);
      return Promise.resolve(
        Response.json({
          data:
            page === 1 ? [hook] : [{ ...hook, id: 'other', url: 'https://old.example/webhook' }],
          meta: { page, total_pages: 2 },
        }),
      );
    });
    await expect(assertCentralNumberWebhook('123', target)).rejects.toMatchObject({
      code: 'central_receiver_not_ready',
    });
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(fetcher.mock.calls.every(([, init]) => init?.method === 'GET')).toBe(true);
  });

  it('fails closed if the complete inventory is not available', async () => {
    fetcher.mockResolvedValue(Response.json({ data: [hook] }));
    await expect(assertCentralNumberWebhook('123', target)).rejects.toMatchObject({
      code: 'invalid_response',
    });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('does not begin saving a connection when the central backend is not configured', async () => {
    vi.stubEnv('PORTAL_BACKEND_URL', '');
    await expect(completeKapsoConnection(agent, '123')).rejects.toThrow(
      'antes de conectar WhatsApp',
    );
    expect(fetcher).not.toHaveBeenCalled();
    expect(sdk.updates).not.toHaveBeenCalled();
  });

  it('does not advance an already connected legacy number past onboarding', async () => {
    sdk.connection.status = 'connected';
    fetcher.mockResolvedValue(
      Response.json({ data: [{ ...hook, kind: 'kapso' }], meta: { page: 1, total_pages: 1 } }),
    );
    expect(await syncKapsoConnection({ ...agent, onboarding_step: 1 })).toBe(false);
    expect(sdk.updates).not.toHaveBeenCalled();
    expect(fetcher.mock.calls.every(([, init]) => init?.method === 'GET')).toBe(true);
  });

  it('advances onboarding only after checking the already connected central receiver', async () => {
    sdk.connection.status = 'connected';
    expect(await syncKapsoConnection({ ...agent, onboarding_step: 1 })).toBe(true);
    expect(sdk.updates.mock.calls).toEqual([['agents', { onboarding_step: 2 }]]);
    expect(fetcher.mock.calls.every(([, init]) => init?.method === 'GET')).toBe(true);
  });
});
