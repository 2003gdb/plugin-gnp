import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { parseListQuery } from '@/lib/crm/list-query';

import { TypeTabs } from './clients-toolbar';
import { FilterNavigation } from './filter-navigation';

const NAV = { visit: () => undefined, warm: () => undefined };

function hrefs(search: string): string[] {
  const query = parseListQuery(Object.fromEntries(new URLSearchParams(search)));
  const html = renderToStaticMarkup(
    createElement(
      FilterNavigation.Provider,
      { value: NAV },
      createElement(TypeTabs, { query, waiting: 0 }),
    ),
  );
  return [...html.matchAll(/href="([^"]*)"/gu)].map((m) => (m[1] ?? '').replaceAll('&amp;', '&'));
}

describe('TypeTabs', () => {
  it('leaves Pólizas and its estado filter when going to Por atender or Clientes', () => {
    const [attention, clients, policies] = hrefs('vista=polizas&estado=cancelada&ramo=vida');
    expect(attention).not.toContain('vista=');
    expect(attention).not.toContain('estado=');
    expect(attention).toContain('ramo=vida');
    expect(clients).not.toContain('vista=');
    expect(clients).not.toContain('estado=');
    expect(policies).toContain('vista=polizas');
  });
});
