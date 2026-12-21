import { NextRequest } from 'next/server';
import { describe, expect, it } from 'vitest';
import { ingestRewrite, ingestTarget } from './ingest-proxy';

describe('ingestTarget', () => {
  it('sends static files and remote config to the assets host', () => {
    expect(ingestTarget('/r9x/static/recorder.js', '?v=1')).toBe(
      'https://us-assets.i.posthog.com/static/recorder.js?v=1',
    );
    expect(ingestTarget('/r9x/array/phc_x/config.js', '')).toBe(
      'https://us-assets.i.posthog.com/array/phc_x/config.js',
    );
  });

  it('sends everything else to the API host', () => {
    expect(ingestTarget('/r9x/e/', '?ip=1')).toBe('https://us.i.posthog.com/e/?ip=1');
  });

  it('ignores other paths', () => {
    expect(ingestTarget('/clientes', '')).toBeNull();
    expect(ingestTarget('/r9xyz/e/', '')).toBeNull();
  });
});

describe('ingestRewrite', () => {
  it('rewrites to PostHog without login cookies', () => {
    const request = new NextRequest('https://portal.example/r9x/e/', {
      headers: { cookie: 'sb-session=secret', 'x-forwarded-for': '203.0.113.7' },
    });
    const response = ingestRewrite(request);
    expect(response?.headers.get('x-middleware-rewrite')).toBe('https://us.i.posthog.com/e/');
    expect(response?.headers.get('x-middleware-request-cookie')).toBeNull();
    expect(response?.headers.get('x-middleware-request-x-forwarded-for')).toBe('203.0.113.7');
    expect(response?.headers.get('x-middleware-override-headers')).not.toContain('cookie');
  });
});
