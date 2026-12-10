import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { ContactLinks } from '@/lib/crm/clients-data';

vi.mock('server-only', () => ({}));
vi.mock('@/app/actions/whatsapp-tab', () => ({
  loadWhatsAppHistory: vi.fn(),
  markWhatsappInterest: vi.fn(),
  readWhatsappInterest: vi.fn(() => Promise.resolve({ ok: true, data: null })),
}));
vi.mock('@/app/actions/case-controls', () => ({
  sendCaseControl: vi.fn(),
  checkEngineControl: vi.fn(),
}));
const { WhatsAppTab } = await import('./whatsapp-tab');
const { controlStatusText } = await import('./whatsapp-composer');

const ACTION = '0193b2c4-0000-7000-8000-0000000000a1';
const CONVERSATION = '0193b2c4-0000-7000-8000-0000000000c1';

function render(links: Partial<ContactLinks>, hasBotEngine = true): string {
  return renderToStaticMarkup(
    createElement(WhatsAppTab, {
      hasBotEngine,
      links: { ids: [], message: null, mfa: false, ...links },
      viewAs: undefined,
    }),
  );
}

describe('WhatsAppTab states', () => {
  it('asks for the second factor once, with no picker', () => {
    const html = render({ mfa: true, message: 'x' });
    expect(html.match(/Verificar/g)).toHaveLength(1);
    expect(html).not.toContain('<select');
    expect(html).not.toContain('xpediente');
  });

  it('says there are no messages when the client has no conversations', () => {
    expect(render({})).toContain('Aún no hay mensajes con este cliente.');
  });

  it('shows a plain error for other read failures', () => {
    expect(render({ message: 'Servicio no disponible' })).toContain(
      'No se pudieron cargar los mensajes.',
    );
  });

  it('offers the assistant when WhatsApp is not connected', () => {
    expect(render({}, false)).not.toContain('Aún no hay mensajes');
  });
});

describe('controlStatusText', () => {
  const action = {
    kind: 'send_agent_message',
    action_id: ACTION,
    conversation_id: CONVERSATION,
  } as const;

  it('uses plain words for each step of a reply', () => {
    expect(controlStatusText({}, false)).toBeNull();
    expect(controlStatusText({ action }, true)?.text).toBe('Enviando…');
    expect(
      controlStatusText({ action, receipt: { action_id: ACTION, status: 'done' } }, false),
    ).toEqual({ text: 'Enviado', error: false });
    expect(
      controlStatusText(
        {
          action,
          receipt: { action_id: ACTION, status: 'rejected', reason: 'service_window_closed' },
        },
        false,
      )?.text,
    ).toContain('24 horas');
  });
});
