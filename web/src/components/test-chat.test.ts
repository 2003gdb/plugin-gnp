import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TestChat } from './test-chat';

afterEach(() => vi.unstubAllGlobals());

describe('CRM-01 · test entry links the real connected channel without sending', () => {
  it('opens only the agent connection and preserves case navigation without sending', () => {
    const fetcher = vi.fn<typeof fetch>();
    const update = vi.fn();
    vi.stubGlobal('fetch', fetcher);
    const html = renderToStaticMarkup(
      createElement(TestChat, {
        onUpdate: update,
        connection: { provider: 'kapso', status: 'connected', display_phone: '+1 (555) 555-0123' },
      }),
    );
    expect(html).toContain('href="https://wa.me/15555550123"');
    expect(html).not.toContain('?text=');
    expect(html).toContain('Si ya aceptaste el aviso de consentimiento, continúa');
    expect(html).toContain('href="/clientes"');
    expect(html).toContain('tú eliges cuándo enviar el mensaje');
    expect(html).not.toContain('<input');
    expect(html).not.toContain('<form');
    expect(fetcher).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
  });

  it.each([
    null,
    { provider: 'test', status: 'connected', display_phone: '+15555550123' },
    { provider: 'kapso', status: 'pending', display_phone: '+15555550123' },
    { provider: 'kapso', status: 'disconnected', display_phone: '+15555550123' },
    { provider: 'kapso', status: 'connected', display_phone: null },
    { provider: 'kapso', status: 'connected', display_phone: 'phone-id-15555550123' },
    { provider: 'kapso', status: 'connected', display_phone: '+05555550123' },
    { provider: 'kapso', status: 'connected', display_phone: '+123' },
    { provider: 'kapso', status: 'connected', display_phone: 'https://example.test/15555550123' },
  ])('does not invent a dialable link for unavailable or invalid connection %j', (connection) => {
    const html = renderToStaticMarkup(createElement(TestChat, { connection }));
    expect(html).not.toContain('https://wa.me/');
    expect(html).toContain('La conexión de WhatsApp no está lista');
    expect(html).not.toContain('<form');
  });

  it('does not link an unfinished onboarding back to its protected client route', () => {
    const html = renderToStaticMarkup(createElement(TestChat, { onboarding: true }));
    expect(html).toContain('Continúa al portal');
    expect(html).not.toContain('href="/clientes"');
    expect(html).not.toContain('<input');
  });
});
