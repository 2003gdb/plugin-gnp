import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { ingestRewrite } from '@/lib/analytics/ingest-proxy';
import { readSessionClaims } from '@/lib/session-claims';
import { publicConfig } from '@/platform/config/public';

// Refreshes the Supabase session cookie on every page request and guards routes:
// signed out users go to /entrar, signed in users skip /entrar and /registro.

// robots.txt is public: crawlers ask for it before opening an agent's page, and they got a redirect
// to the login screen instead. Suspected cause, not confirmed, of Meta's signup failing to open an
// agent's page on 2026-11-17.
const PUBLIC_PATHS = [
  '/',
  '/entrar',
  '/registro',
  '/confirma-correo',
  '/recuperar',
  '/nueva-contrasena',
  '/auth/confirm',
  '/auth/enlace',
  '/robots.txt',
  // The WhatsApp and CRM demo animations, shared publicly.
  '/demo',
  '/demo/crm',
];
const AUTH_PAGES = ['/entrar', '/registro', '/confirma-correo', '/recuperar'];
function isPublicPath(path: string): boolean {
  return PUBLIC_PATHS.includes(path);
}

/** A redirect must keep the refreshed session and the SDK's cache protection. */
function redirectWithSession(input: {
  request: NextRequest;
  pathname: string;
  response: NextResponse;
  authHeaders: Headers;
}): NextResponse {
  const url = input.request.nextUrl.clone();
  url.pathname = input.pathname;
  const redirected = NextResponse.redirect(url);
  input.response.cookies.getAll().forEach((cookie) => redirected.cookies.set(cookie));
  input.authHeaders.forEach((value, key) => {
    redirected.headers.set(key, value);
  });
  return redirected;
}

export async function proxy(request: NextRequest): Promise<NextResponse> {
  // Analytics traffic skips the session and login checks: it fires on the login page too.
  const ingest = ingestRewrite(request);
  if (ingest !== null) return ingest;

  let response = NextResponse.next({ request });
  const authHeaders = new Headers();

  const { supabaseUrl, supabasePublishableKey } = publicConfig();
  const supabase = createServerClient(supabaseUrl, supabasePublishableKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (toSet, headers) => {
        toSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        toSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headers).forEach(([key, value]) => {
          response.headers.set(key, value);
          authHeaders.set(key, value);
        });
      },
    },
  });

  // getClaims validates the JWT; do not run code between client creation and this call.
  const { data } = await supabase.auth.getClaims();
  const session = readSessionClaims(data?.claims);
  const path = request.nextUrl.pathname;

  if (session === null && !isPublicPath(path)) {
    return redirectWithSession({ request, pathname: '/entrar', response, authHeaders });
  }
  if (session === null) return response;
  // An account created with a temporary password replaces it before anything else.
  if (session.mustChangePassword && path !== '/nueva-contrasena' && !isPublicPath(path)) {
    return redirectWithSession({ request, pathname: '/nueva-contrasena', response, authHeaders });
  }
  if (AUTH_PAGES.includes(path)) {
    // requireAgent sends a missing/unreadable profile to /entrar. Redirecting on the session alone
    // would send that visitor straight back to /clientes forever.
    const { data: agent, error } = await supabase
      .from('agents')
      .select('id')
      .eq('id', session.agentId)
      .maybeSingle();
    if (error === null && agent !== null) {
      return redirectWithSession({ request, pathname: '/clientes', response, authHeaders });
    }
  }
  return response;
}

export const config = {
  // Skip API routes (webhooks authenticate themselves), static files, images and the browser OCR files.
  matcher: [
    '/((?!api|_next/static|_next/image|ocr/|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)',
  ],
};
