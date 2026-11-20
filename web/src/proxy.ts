import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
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
  '/auth/confirm',
  '/robots.txt',
];
const AUTH_PAGES = ['/entrar', '/registro', '/confirma-correo'];
// Each agent's public page: /agente/<slug>.
const PUBLIC_PREFIX = '/agente/';

function isPublicPath(path: string): boolean {
  return PUBLIC_PATHS.includes(path) || path.startsWith(PUBLIC_PREFIX);
}

export async function proxy(request: NextRequest): Promise<NextResponse> {
  let response = NextResponse.next({ request });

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
        });
      },
    },
  });

  // getClaims validates the JWT; do not run code between client creation and this call.
  const { data } = await supabase.auth.getClaims();
  const signedIn = Boolean(data?.claims);
  const path = request.nextUrl.pathname;

  if (!signedIn && !isPublicPath(path)) {
    const url = request.nextUrl.clone();
    url.pathname = '/entrar';
    return NextResponse.redirect(url);
  }
  if (signedIn && AUTH_PAGES.includes(path)) {
    const url = request.nextUrl.clone();
    url.pathname = '/clientes';
    return NextResponse.redirect(url);
  }
  return response;
}

export const config = {
  // Skip API routes (webhooks authenticate themselves), static files and images.
  matcher: [
    '/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)',
  ],
};
