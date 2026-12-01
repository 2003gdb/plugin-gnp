import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TestChat } from './test-chat';

afterEach(() => vi.unstubAllGlobals());

describe('CRM-01 · retired test chat keeps navigation without simulating the real assistant', () => {
  it('shows the case entry without an input, reset or network side effect', () => {
    const fetcher = vi.fn<typeof fetch>();
    const update = vi.fn();
    vi.stubGlobal('fetch', fetcher);
    const html = renderToStaticMarkup(createElement(TestChat, { onUpdate: update }));
    expect(html).toContain('La prueba de chat anterior está retirada');
    expect(html).toContain('href="/clientes"');
    expect(html).toContain('Esta pantalla no envía mensajes ni crea conversaciones');
    expect(html).not.toContain('<input');
    expect(html).not.toContain('<form');
    expect(fetcher).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
  });

  it('does not link an unfinished onboarding back to its protected client route', () => {
    const html = renderToStaticMarkup(createElement(TestChat, { onboarding: true }));
    expect(html).toContain('Continúa al portal');
    expect(html).not.toContain('href="/clientes"');
    expect(html).not.toContain('<input');
  });
});
