import type { SupabaseClient } from '@supabase/supabase-js';

type Mfa = SupabaseClient['auth']['mfa'];
export type TotpSetup =
  | { readonly kind: 'factor'; readonly id: string }
  | { readonly kind: 'enroll' }
  | { readonly kind: 'error' };
export interface TotpEnrollment {
  readonly id: string;
  readonly qr: string;
  readonly secret: string;
}

/** Enrollment is a separate user action; merely opening the page never creates another factor. */
export async function totpSetup(mfa: Pick<Mfa, 'listFactors'>): Promise<TotpSetup> {
  try {
    const result = await mfa.listFactors();
    if (result.error !== null) return { kind: 'error' };
    const factor = result.data.totp[0];
    return factor === undefined ? { kind: 'enroll' } : { kind: 'factor', id: factor.id };
  } catch {
    return { kind: 'error' };
  }
}

/** QR and recovery text stay in this browser's memory, never in logs, URLs or server props. */
export async function enrollTotp(
  request: () => Promise<{
    readonly data: {
      readonly id: string;
      readonly totp: { readonly qr_code: string; readonly secret: string };
    } | null;
    readonly error: unknown;
  }>,
): Promise<TotpEnrollment | undefined> {
  try {
    const result = await request();
    if (result.error !== null || result.data === null) return undefined;
    const { id, totp } = result.data;
    if (!totp.qr_code.startsWith('data:image/svg+xml;utf-8,')) return undefined;
    return { id, qr: totp.qr_code, secret: totp.secret };
  } catch {
    return undefined;
  }
}

/** A successful HTTP response alone does not prove the session reached the required assurance. */
export async function verifyTotp(
  mfa: Pick<Mfa, 'challengeAndVerify' | 'getAuthenticatorAssuranceLevel'>,
  input: { readonly id: string; readonly code: string },
): Promise<boolean> {
  if (!/^\d{6}$/u.test(input.code)) return false;
  try {
    const verified = await mfa.challengeAndVerify({ factorId: input.id, code: input.code });
    if (verified.error !== null) return false;
    const assurance = await mfa.getAuthenticatorAssuranceLevel();
    return assurance.error === null && assurance.data.currentLevel === 'aal2';
  } catch {
    return false;
  }
}
