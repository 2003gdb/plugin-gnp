import { isAuthApiError, isAuthSessionMissingError } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/client';

// A failed save while the session is gone used to leave a "reload" message; the agent had to leave
// the portal by hand. Call this where a save fails: signed out agents go straight to the login.

interface UserReader {
  readonly auth: {
    getUser: () => Promise<{ data: { user: unknown }; error: unknown }>;
  };
}

/** True only when Supabase says the session is gone. Network errors and rate limits are not that. */
export async function isSignedOut(client: UserReader): Promise<boolean> {
  const { data, error } = await client.auth.getUser();
  if (error === null) return data.user === null;
  if (isAuthSessionMissingError(error)) return true;
  // 400 is a refresh token that was revoked or already used; 401 and 403 an expired or rejected token.
  return isAuthApiError(error) && [400, 401, 403].includes(error.status);
}

/** Sends the agent to the login when the session is gone. Resolves true when it did. */
export async function redirectIfSignedOut(): Promise<boolean> {
  try {
    if (!(await isSignedOut(createClient()))) return false;
  } catch {
    return false;
  }
  window.location.assign('/entrar');
  return true;
}
