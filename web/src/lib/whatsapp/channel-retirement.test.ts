import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET, POST } from '@/app/api/simulador/route';
import { POST as jotform } from '@/app/api/jotform/message/route';

const sdk = vi.hoisted(() => ({ created: vi.fn() }));
vi.mock('server-only', () => ({}));
vi.mock('next/headers', () => ({
  cookies: () => Promise.resolve({ getAll: () => [], set: () => undefined }),
}));
vi.mock('@supabase/ssr', () => ({
  createServerClient: () => {
    sdk.created();
    return { auth: { getClaims: () => Promise.resolve({ data: null }) } };
  },
}));

const fetcher = vi.fn<typeof fetch>();
// Next may supply a request to handlers that deliberately do not consume any arguments.
const simulatorPost: (request: Request) => Response | Promise<Response> = POST;
const jotformPost: (request: Request) => Response | Promise<Response> = jotform;

beforeEach(() => {
  sdk.created.mockClear();
  fetcher.mockReset().mockRejectedValue(new Error('unexpected outbound request'));
  vi.stubGlobal('fetch', fetcher);
  vi.stubEnv('SUPABASE_SECRET_KEY', 'synthetic-server-secret');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://test-project.supabase.co');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'synthetic-public-key');
  vi.stubEnv('JOTFORM_API_KEY', '');
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('CRM-01 · retired synchronous channels never fall back to the legacy bot', () => {
  it('does not read stored simulated customers', () => {
    const response = GET();
    expect(response.status).toBe(410);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(sdk.created).not.toHaveBeenCalled();
    expect(fetcher).not.toHaveBeenCalled();
  });

  it.each([{ text: 'Hola sintético' }, { reset: true }])(
    'neither sends nor deletes a simulated conversation: %j',
    async (body) => {
      const response = await simulatorPost(
        new Request('https://portal.example/api/simulador', {
          method: 'POST',
          body: JSON.stringify(body),
        }),
      );
      expect(response.status).toBe(410);
      expect(sdk.created).not.toHaveBeenCalled();
      expect(fetcher).not.toHaveBeenCalled();
    },
  );

  it('does not authenticate, parse or return generated replies to the retired Jotform bridge', async () => {
    const request = new Request('https://portal.example/api/jotform/message', {
      method: 'POST',
      body: '{invalid JSON',
    });
    const text = vi.spyOn(request, 'text');
    const response = await jotformPost(request);
    expect(response.status).toBe(410);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).not.toHaveProperty('reply');
    expect(text).not.toHaveBeenCalled();
    expect(sdk.created).not.toHaveBeenCalled();
    expect(fetcher).not.toHaveBeenCalled();
  });
});
