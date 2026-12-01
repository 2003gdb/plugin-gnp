import { AuthError } from '@supabase/supabase-js';
import { describe, expect, it, vi } from 'vitest';
import { enrollTotp, totpSetup, verifyTotp } from './mfa.ts';

const assurance = (currentLevel: 'aal1' | 'aal2') => ({
  data: { currentLevel, nextLevel: 'aal2' as const, currentAuthenticationMethods: [] },
  error: null,
});
const verified = {
  data: {
    access_token: 'synthetic-access',
    token_type: 'bearer' as const,
    expires_in: 3600,
    refresh_token: 'synthetic-refresh',
    user: {
      id: 'synthetic-user',
      app_metadata: {},
      user_metadata: {},
      aud: 'authenticated',
      created_at: '2026-11-27',
    },
  },
  error: null,
};

describe('CRM-01 session verification', () => {
  it('offers enrollment only after a successful empty factor lookup, never after a lookup failure', async () => {
    expect(
      await totpSetup({ listFactors: vi.fn().mockRejectedValue(new Error('offline')) }),
    ).toEqual({ kind: 'error' });
    expect(
      await totpSetup({
        listFactors: () =>
          Promise.resolve({
            data: { all: [], totp: [], phone: [], webauthn: [], recovery_code: [] },
            error: null,
          }),
      }),
    ).toEqual({ kind: 'enroll' });
  });

  it('reuses an existing verified TOTP factor', async () => {
    const factor = {
      id: 'existing',
      factor_type: 'totp' as const,
      status: 'verified' as const,
      created_at: '2026-11-27',
      updated_at: '2026-11-27',
    };
    expect(
      await totpSetup({
        listFactors: () =>
          Promise.resolve({
            data: { all: [factor], totp: [factor], phone: [], webauthn: [], recovery_code: [] },
            error: null,
          }),
      }),
    ).toEqual({ kind: 'factor', id: 'existing' });
  });

  it('never uses an external QR URL or exposes a provider error to the form', async () => {
    expect(
      await enrollTotp(() =>
        Promise.resolve({
          data: {
            id: 'new',
            type: 'totp',
            totp: {
              qr_code: 'https://example.invalid/collect',
              secret: 'synthetic',
              uri: 'synthetic',
            },
          },
          error: null,
        }),
      ),
    ).toBeUndefined();
    expect(
      await enrollTotp(() =>
        Promise.resolve({ data: null, error: new AuthError('private detail') }),
      ),
    ).toBeUndefined();
  });

  it('rejects a malformed code before creating a challenge', async () => {
    const challengeAndVerify = vi.fn().mockResolvedValue(verified);
    const mfa = {
      challengeAndVerify,
      getAuthenticatorAssuranceLevel: () => Promise.resolve(assurance('aal2')),
    };
    for (const code of ['12345', '1234567', ' 123456', 'abcdef'])
      expect(await verifyTotp(mfa, { id: 'factor', code })).toBe(false);
    expect(challengeAndVerify).not.toHaveBeenCalled();
  });

  it('requires the verified session to reach aal2, including an explicit negative control', async () => {
    const challengeAndVerify = vi.fn().mockResolvedValue(verified);
    expect(
      await verifyTotp(
        {
          challengeAndVerify,
          getAuthenticatorAssuranceLevel: () => Promise.resolve(assurance('aal1')),
        },
        { id: 'factor', code: '123456' },
      ),
    ).toBe(false);
    expect(
      await verifyTotp(
        {
          challengeAndVerify,
          getAuthenticatorAssuranceLevel: () => Promise.resolve(assurance('aal2')),
        },
        { id: 'factor', code: '123456' },
      ),
    ).toBe(true);
    expect(challengeAndVerify).toHaveBeenLastCalledWith({ factorId: 'factor', code: '123456' });
  });
});
