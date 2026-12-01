import { z } from 'zod';

const originSchema = z.url().refine((value) => {
  const url = new URL(value);
  return (
    url.username === '' &&
    url.password === '' &&
    url.pathname === '/' &&
    url.search === '' &&
    url.hash === '' &&
    (url.protocol === 'https:' || (url.protocol === 'http:' && url.hostname === '127.0.0.1'))
  );
});

/** Server-only backend settings; never returned to a component or placed in a browser URL. */
export function parseEnginePortal(raw: {
  readonly backendUrl?: string | undefined;
  readonly bypassSecret?: string | undefined;
}): { readonly backendUrl: string | undefined; readonly bypassSecret: string | undefined } {
  return {
    backendUrl:
      raw.backendUrl === undefined || raw.backendUrl === ''
        ? undefined
        : originSchema.parse(raw.backendUrl),
    bypassSecret: raw.bypassSecret === '' ? undefined : raw.bypassSecret,
  };
}

export function enginePortalConfig(): ReturnType<typeof parseEnginePortal> {
  return parseEnginePortal({
    backendUrl: process.env['PORTAL_BACKEND_URL'],
    bypassSecret: process.env['PORTAL_BACKEND_BYPASS_SECRET'],
  });
}
