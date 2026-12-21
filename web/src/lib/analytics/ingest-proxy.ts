import { NextResponse, type NextRequest } from 'next/server';

// PostHog traffic goes through our own domain, so ad blockers that block posthog.com
// do not drop events or replays. The path is not a word blockers look for.
// Set NEXT_PUBLIC_POSTHOG_HOST to this path to turn it on.
export const INGEST_PATH = '/r9x';

const ASSETS_HOST = 'https://us-assets.i.posthog.com';
const API_HOST = 'https://us.i.posthog.com';

/** PostHog URL for a request under INGEST_PATH, or null for any other path. */
export function ingestTarget(pathname: string, search: string): string | null {
  if (!pathname.startsWith(`${INGEST_PATH}/`)) return null;
  const rest = pathname.slice(INGEST_PATH.length);
  const host = rest.startsWith('/static/') || rest.startsWith('/array/') ? ASSETS_HOST : API_HOST;
  return `${host}${rest}${search}`;
}

/** Forwards the request to PostHog without our login cookies. */
export function ingestRewrite(request: NextRequest): NextResponse | null {
  const target = ingestTarget(request.nextUrl.pathname, request.nextUrl.search);
  if (target === null) return null;
  const headers = new Headers(request.headers);
  headers.delete('cookie');
  return NextResponse.rewrite(new URL(target), { request: { headers } });
}
