import {
  AuthApiError,
  AuthRetryableFetchError,
  AuthSessionMissingError,
} from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';
import { isSignedOut } from './signed-out';

function clientWith(result: { user: object | null; error: Error | null }) {
  return {
    auth: { getUser: () => Promise.resolve({ data: { user: result.user }, error: result.error }) },
  };
}

describe('isSignedOut', () => {
  it('is false while the user is signed in', async () => {
    expect(await isSignedOut(clientWith({ user: { id: 'a' }, error: null }))).toBe(false);
  });

  it('is true when there is no session', async () => {
    const error = new AuthSessionMissingError();
    expect(await isSignedOut(clientWith({ user: null, error }))).toBe(true);
  });

  it('is true when the server rejects the token', async () => {
    const error = new AuthApiError('Invalid Refresh Token', 400, 'refresh_token_not_found');
    expect(await isSignedOut(clientWith({ user: null, error }))).toBe(true);
    const expired = new AuthApiError('JWT expired', 401, 'bad_jwt');
    expect(await isSignedOut(clientWith({ user: null, error: expired }))).toBe(true);
  });

  it('is false when the network failed, so a flaky connection never logs anyone out', async () => {
    const error = new AuthRetryableFetchError('offline', 0);
    expect(await isSignedOut(clientWith({ user: null, error }))).toBe(false);
  });

  it('is false for other API errors such as rate limits', async () => {
    const error = new AuthApiError('Too many requests', 429, 'over_request_rate_limit');
    expect(await isSignedOut(clientWith({ user: null, error }))).toBe(false);
  });
});
