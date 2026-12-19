import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { lookupGenderSuggestion } from '@/app/actions/gender-suggestion';
import type { ProviderResult } from './remote-http';

const deps = vi.hoisted(() => ({
  config: vi.fn(),
  session: vi.fn(),
  rpc: vi.fn(),
  quota: vi.fn(),
  request: vi.fn<(name: string, key: string) => Promise<ProviderResult>>(),
  warn: vi.fn(),
}));
vi.mock('server-only', () => ({}));
vi.mock('@/lib/crm/agenda-session', () => ({ readCrmSession: deps.session }));
vi.mock('@/platform/config/server', () => ({ serverConfig: deps.config }));
vi.mock('@/platform/logger', () => ({ logger: { warn: deps.warn } }));
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({ rpc: deps.rpc }) }));
vi.mock('./remote-http', () => ({ requestGenderize: deps.request }));

beforeEach(() => {
  vi.resetAllMocks();
  deps.config.mockReturnValue({ genderizeApiKey: 'dummy' });
  deps.session.mockResolvedValue({ ok: true, value: { agentId: 'own-agent' } });
  deps.rpc.mockReturnValue({ abortSignal: deps.quota });
  deps.quota.mockResolvedValue({ error: null, data: true });
  deps.request.mockResolvedValue({ ok: true, gender: 'femenino' });
});
afterEach(() => vi.useRealTimers());

describe('optional Genderize suggestion through the server action', () => {
  it.each(['Ana Pérez', 'María José', 'ACME@example.test', '1234', 'x', 'A'.repeat(41)])(
    'rejects a malformed or composite name: %s',
    async (input) => {
      await expect(lookupGenderSuggestion(input)).resolves.toBeNull();
      expect(deps.rpc).not.toHaveBeenCalled();
      expect(deps.request).not.toHaveBeenCalled();
    },
  );

  it('returns no suggestion if the credential or verified own CRM session is missing', async () => {
    deps.config.mockReturnValueOnce({});
    await expect(lookupGenderSuggestion('Alba')).resolves.toBeNull();
    expect(deps.session).not.toHaveBeenCalled();
    deps.session.mockResolvedValueOnce({ ok: false, error: 'forbidden' });
    await expect(lookupGenderSuggestion('Alba')).resolves.toBeNull();
    expect(deps.rpc).not.toHaveBeenCalled();
    expect(deps.request).not.toHaveBeenCalled();
  });

  it('charges only the verified agent, deduplicates lookups, and authenticates before cache hits', async () => {
    const result = Promise.withResolvers<ProviderResult>();
    deps.request.mockReturnValue(result.promise);
    const first = lookupGenderSuggestion('Zoé');
    const second = lookupGenderSuggestion('  zoé ');
    await vi.waitFor(() => {
      expect(deps.request).toHaveBeenCalledOnce();
    });
    expect(deps.request).toHaveBeenCalledWith('ZOÉ', 'dummy');
    expect(deps.rpc).toHaveBeenCalledExactlyOnceWith('claim_gender_suggestion', {
      p_agent: 'own-agent',
    });
    result.resolve({ ok: true, gender: 'femenino' });
    await expect(Promise.all([first, second])).resolves.toEqual(['femenino', 'femenino']);
    await expect(lookupGenderSuggestion('Zoé')).resolves.toBe('femenino');
    deps.session.mockResolvedValueOnce({ ok: false });
    await expect(lookupGenderSuggestion('Zoé')).resolves.toBeNull();
    expect(deps.rpc).toHaveBeenCalledOnce();
  });

  it('keeps manual selection available when the quota is exhausted or unavailable', async () => {
    deps.quota.mockResolvedValueOnce({ data: false, error: null });
    await expect(lookupGenderSuggestion('Rosa')).resolves.toBeNull();
    deps.quota.mockResolvedValueOnce({ data: null, error: { message: 'sensitive' } });
    await expect(lookupGenderSuggestion('Rosa')).resolves.toBeNull();
    expect(deps.request).not.toHaveBeenCalled();
    expect(deps.warn).toHaveBeenCalledExactlyOnceWith('genderize_lookup_failed', {
      reason: 'quota_unavailable',
    });
  });

  it('logs only a reason code if the provider fails', async () => {
    deps.request.mockRejectedValueOnce(new Error('Name and key must stay private'));
    await expect(lookupGenderSuggestion('Ana')).resolves.toBeNull();
    expect(deps.warn).toHaveBeenCalledExactlyOnceWith('genderize_lookup_failed', {
      reason: 'unavailable',
    });
  });

  it('backs off on a 429 without retrying and then accepts a later lookup', async () => {
    vi.useFakeTimers();
    deps.request.mockResolvedValueOnce({ ok: false, reason: 'rate_limited' });
    await expect(lookupGenderSuggestion('Itzel')).resolves.toBeNull();
    await expect(lookupGenderSuggestion('Iván')).resolves.toBeNull();
    expect(deps.rpc).toHaveBeenCalledOnce();
    vi.advanceTimersByTime(61_000);
    await expect(lookupGenderSuggestion('Itzel')).resolves.toBe('femenino');
  });
});
