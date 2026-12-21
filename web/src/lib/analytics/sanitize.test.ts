import { describe, expect, it } from 'vitest';
import { parseAnalytics } from '@/platform/config/analytics';
import { sanitizeProperties, stripSearch } from './sanitize';

describe('stripSearch', () => {
  it('hides the search text and keeps the other params', () => {
    expect(stripSearch('https://x.mx/clientes?q=Juan%20P%C3%A9rez&tipo=cliente')).toBe(
      'https://x.mx/clientes?q=oculto&tipo=cliente',
    );
  });

  it('leaves URLs without q and non-URLs unchanged', () => {
    expect(stripSearch('https://x.mx/clientes?atender=todas')).toBe(
      'https://x.mx/clientes?atender=todas',
    );
    expect(stripSearch('/clientes')).toBe('/clientes');
    expect(stripSearch('faq=1 text')).toBe('faq=1 text');
  });
});

describe('sanitizeProperties', () => {
  it('cleans current URL and referrer only', () => {
    const props: Record<string, unknown> = {
      $current_url: 'https://x.mx/clientes?q=ana',
      $referrer: 'https://x.mx/clientes?q=luis',
      other: 'https://x.mx/clientes?q=keep',
    };
    sanitizeProperties(props);
    expect(props['$current_url']).toBe('https://x.mx/clientes?q=oculto');
    expect(props['$referrer']).toBe('https://x.mx/clientes?q=oculto');
    expect(props['other']).toBe('https://x.mx/clientes?q=keep');
  });
});

describe('parseAnalytics', () => {
  it('is off unless both values are set', () => {
    expect(parseAnalytics(undefined, 'https://us.i.posthog.com')).toBeNull();
    expect(parseAnalytics('phc_x', ' ')).toBeNull();
    expect(parseAnalytics(' phc_x ', 'https://us.i.posthog.com')).toEqual({
      token: 'phc_x',
      host: 'https://us.i.posthog.com',
    });
  });
});
