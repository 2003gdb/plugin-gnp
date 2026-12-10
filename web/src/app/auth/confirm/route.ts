// Landing for the link in Supabase's "Confirm signup" and "Reset password" emails.
// Accepts both link styles:
//  - ?token_hash=...&type=email|recovery  (custom email template; works on another device)
//  - ?code=...                            (default template, PKCE; same browser)
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { logger } from '@/platform/logger';

const OtpType = z.enum(['signup', 'email', 'invite', 'magiclink', 'recovery', 'email_change']);

/** Signs the agent in from the link's params. Returns the error, or null when it worked. */
async function signInFromLink(searchParams: URLSearchParams): Promise<Error | null> {
  const authError = searchParams.get('error_code') ?? searchParams.get('error');
  if (authError !== null && authError !== '') {
    return new Error(searchParams.get('error_description') ?? authError);
  }

  const tokenHash = searchParams.get('token_hash');
  const type = OtpType.safeParse(searchParams.get('type'));
  const code = searchParams.get('code');

  const supabase = await createClient();
  if (tokenHash !== null && tokenHash !== '' && type.success) {
    const { error } = await supabase.auth.verifyOtp({ type: type.data, token_hash: tokenHash });
    return error;
  }
  if (code !== null && code !== '') {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    return error;
  }
  return new Error('link sin token');
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const { searchParams } = request.nextUrl;
  const type = searchParams.get('type');
  const defaultNext = type === 'recovery' ? '/nueva-contrasena' : '/bienvenida';
  // Only same-site paths, so the link cannot bounce agents to another website.
  const nextParam = searchParams.get('next') ?? defaultNext;
  const next = nextParam.startsWith('/') && !nextParam.startsWith('//') ? nextParam : defaultNext;
  const isRecovery = type === 'recovery' || next === '/nueva-contrasena';

  const error = await signInFromLink(searchParams);

  const url = request.nextUrl.clone();
  url.search = '';
  if (error !== null) {
    logger.error('auth_confirm_failed', { error });
    url.pathname = isRecovery ? '/recuperar' : '/entrar';
    url.searchParams.set('aviso', 'link');
  } else {
    url.pathname = next;
  }
  return NextResponse.redirect(url);
}
