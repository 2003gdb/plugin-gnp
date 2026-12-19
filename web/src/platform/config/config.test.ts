import { describe, expect, it, vi } from 'vitest';

// server.ts imports 'server-only', which throws outside a React Server Component build.
vi.mock('server-only', () => ({}));

const { parsePublic } = await import('./public.ts');
const { parseServer } = await import('./server.ts');

describe('parsePublic', () => {
  it('accepts a URL and a key', () => {
    expect(
      parsePublic({ supabaseUrl: 'http://127.0.0.1:55321', supabasePublishableKey: 'pk' }),
    ).toEqual({ supabaseUrl: 'http://127.0.0.1:55321', supabasePublishableKey: 'pk' });
  });

  it('names what is missing', () => {
    expect(() =>
      parsePublic({ supabaseUrl: undefined, supabasePublishableKey: undefined }),
    ).toThrow(/supabaseUrl, supabasePublishableKey/);
  });
});

describe('parseServer', () => {
  const base = {
    SUPABASE_SECRET_KEY: 'sk',
    APP_URL: undefined,
    KAPSO_API_KEY: undefined,
    KAPSO_WEBHOOK_SECRET: undefined,
    JOTFORM_API_KEY: undefined,
  };

  it('defaults APP_URL to localhost and leaves Kapso off', () => {
    expect(parseServer(base)).toEqual({
      supabaseSecretKey: 'sk',
      appUrl: 'http://localhost:3000',
      kapsoApiKey: undefined,
      kapsoWebhookSecret: undefined,
      jotformApiKey: undefined,
      genderizeApiKey: undefined,
      adminUserIds: [],
    });
  });

  it('reads the admin allowlist as ids and refuses anything that is not one', () => {
    const id = '11111111-1111-4111-8111-111111111111';
    expect(parseServer({ ...base, ADMIN_USER_IDS: ` ${id} ` }).adminUserIds).toEqual([id]);
    expect(() => parseServer({ ...base, ADMIN_USER_IDS: 'carlos' })).toThrow(/adminUserIds/u);
  });

  it('treats an empty Kapso key as not configured', () => {
    expect(parseServer({ ...base, KAPSO_API_KEY: '' }).kapsoApiKey).toBeUndefined();
  });

  it('drops the line break a pasted secret carries', () => {
    expect(parseServer({ ...base, JOTFORM_API_KEY: 'abc123\n' }).jotformApiKey).toBe('abc123');
  });

  it('fails without the secret key', () => {
    expect(() => parseServer({ ...base, SUPABASE_SECRET_KEY: undefined })).toThrow(
      /supabaseSecretKey/,
    );
  });
});
