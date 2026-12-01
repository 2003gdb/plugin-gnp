import { createHmac } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST } from '@/app/api/kapso/webhook/route';
import { RELAY_BODY_LIMIT, relayKapsoWebhook } from './webhook-relay';

vi.mock('server-only', () => ({}));

const secret = 'synthetic-webhook-secret';
const raw = ' {\n"object" : "whatsapp_business_account", "entry" : [], "extra":"á"\n}\n';
const fetcher = vi.fn<typeof fetch>();
const signatureOf = (body: string): string =>
  createHmac('sha256', secret).update(body).digest('hex');
const options = { backendUrl: 'https://engine.example', bypassSecret: 'synthetic-bypass', secret };

function delivery(body: string): Request {
  return new Request('https://portal.example/api/kapso/webhook', {
    method: 'POST',
    body,
    headers: {
      'Content-Type': 'application/json',
      'x-webhook-signature': signatureOf(body),
      'x-idempotency-key': 'synthetic-delivery',
      Authorization: 'Bearer never-forward-this',
      Cookie: 'never-forward-this=synthetic',
      'x-vercel-protection-bypass': 'untrusted-incoming-bypass',
    },
  });
}

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://test-project.supabase.co');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'synthetic-public-key');
  vi.stubEnv('SUPABASE_SECRET_KEY', 'synthetic-server-secret');
  vi.stubEnv('KAPSO_WEBHOOK_SECRET', secret);
  vi.stubEnv('PORTAL_BACKEND_URL', 'https://engine.example');
  vi.stubEnv('PORTAL_BACKEND_BYPASS_SECRET', 'synthetic-backend-bypass');
  fetcher.mockReset().mockResolvedValue(new Response(null, { status: 200 }));
  vi.stubGlobal('fetch', fetcher);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('CRM-01 · the portal relays signed Meta bytes to the central receiver only', () => {
  it('waits for the backend and forwards the original bytes/signature without browser credentials', async () => {
    expect((await POST(delivery(raw))).status).toBe(200);
    expect(fetcher).toHaveBeenCalledTimes(1);
    const forwarded = fetcher.mock.calls[0];
    if (forwarded === undefined) throw new Error('central request missing');
    expect(forwarded[0]).toEqual(new URL('https://engine.example/webhooks/kapso'));
    const body = forwarded[1]?.body;
    if (!(body instanceof ArrayBuffer)) throw new Error('original bytes were not forwarded');
    expect(Buffer.from(body)).toEqual(Buffer.from(raw));
    const headers = new Headers(forwarded[1]?.headers);
    expect(headers.get('x-webhook-signature')).toBe(signatureOf(raw));
    expect(headers.get('x-idempotency-key')).toBe('synthetic-delivery');
    expect(headers.get('x-vercel-protection-bypass')).toBe('synthetic-backend-bypass');
    expect(headers.has('authorization')).toBe(false);
    expect(headers.has('cookie')).toBe(false);
    expect(headers.has('x-api-key')).toBe(false);
    expect(forwarded[1]?.redirect).toBe('error');
  });

  it('rejects a signed native Kapso payload instead of acknowledging or executing the old bot', async () => {
    const native = JSON.stringify({ phone_number_id: '123', message: { id: 'synthetic-message' } });
    expect((await POST(delivery(native))).status).toBe(422);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('rejects the native-event header even on a Meta-shaped body, after verifying the signature', async () => {
    const request = delivery(raw);
    request.headers.set('x-webhook-event', 'whatsapp.message.received');
    expect((await relayKapsoWebhook(request, options)).status).toBe(422);
    const invalid = delivery(raw);
    invalid.headers.set('x-webhook-event', 'whatsapp.message.received');
    invalid.headers.set('x-webhook-signature', '0'.repeat(64));
    expect((await relayKapsoWebhook(invalid, options)).status).toBe(401);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it.each([
    { backendUrl: undefined },
    { backendUrl: 'http://untrusted.example' },
    { backendUrl: 'https://user:password@engine.example' },
    { secret: undefined },
    { secret: '' },
  ])('fails closed before forwarding when configuration is invalid: %j', async (change) => {
    expect((await relayKapsoWebhook(delivery(raw), { ...options, ...change })).status).toBe(503);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('checks the signature before attempting to parse malformed JSON', async () => {
    const request = delivery('{invalid JSON');
    request.headers.set('x-webhook-signature', '0'.repeat(64));
    expect((await relayKapsoWebhook(request, options)).status).toBe(401);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('rejects malformed JSON after a valid signature, without forwarding', async () => {
    expect((await relayKapsoWebhook(delivery('{invalid JSON'), options)).status).toBe(400);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('accepts uppercase hex without changing the forwarded signature or body', async () => {
    const request = delivery(raw);
    request.headers.set('x-webhook-signature', signatureOf(raw).toUpperCase());
    expect((await relayKapsoWebhook(request, options)).status).toBe(200);
    expect(new Headers(fetcher.mock.calls[0]?.[1]?.headers).get('x-webhook-signature')).toBe(
      signatureOf(raw).toUpperCase(),
    );
  });

  it.each([true, false])('caps oversized bodies with declared length=%s', async (declared) => {
    const request = declared
      ? delivery(raw)
      : new Request('https://portal.example/api/kapso/webhook', {
          method: 'POST',
          body: new Uint8Array(RELAY_BODY_LIMIT + 1).buffer,
        });
    if (declared) request.headers.set('content-length', String(RELAY_BODY_LIMIT + 1));
    expect((await relayKapsoWebhook(request, options)).status).toBe(413);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it.each([204, 302, 401, 403, 404, 500])(
    'never acknowledges an upstream status %s',
    async (status) => {
      fetcher.mockResolvedValue(new Response(null, { status }));
      expect((await relayKapsoWebhook(delivery(raw), options)).status).toBe(502);
      expect(fetcher).toHaveBeenCalledTimes(1);
    },
  );

  it('does not expose upstream bodies or transport errors and never falls back', async () => {
    fetcher.mockResolvedValue(new Response('synthetic-upstream-secret', { status: 500 }));
    const refused = await relayKapsoWebhook(delivery(raw), options);
    expect(await refused.text()).not.toContain('synthetic-upstream-secret');
    fetcher.mockReset().mockRejectedValue(new Error('synthetic-transport-secret'));
    const unavailable = await relayKapsoWebhook(delivery(raw), options);
    expect(unavailable.status).toBe(503);
    expect(await unavailable.text()).not.toContain('synthetic-transport-secret');
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('does not acknowledge until the central receiver has answered', async () => {
    let finish: ((response: Response) => void) | undefined;
    fetcher.mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    let acknowledged = false;
    const pending = relayKapsoWebhook(delivery(raw), options).then((response) => {
      acknowledged = true;
      return response;
    });
    await vi.waitFor(() => {
      expect(fetcher).toHaveBeenCalledTimes(1);
    });
    expect(acknowledged).toBe(false);
    if (finish === undefined) throw new Error('central request not pending');
    finish(new Response(null, { status: 200 }));
    expect((await pending).status).toBe(200);
  });
});
