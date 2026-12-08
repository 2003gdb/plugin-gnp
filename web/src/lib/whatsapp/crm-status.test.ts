import { describe, expect, it } from 'vitest';
import { whatsappCrmStatus } from './crm-status.ts';

describe('whatsappCrmStatus', () => {
  it('reports connected cleanly with the display phone', () => {
    expect(
      whatsappCrmStatus({
        provider: 'kapso',
        status: 'connected',
        display_phone: '+52 55 1234 5678',
      }),
    ).toEqual({
      kind: 'connected',
      tone: 'green',
      label: 'Conectado',
      detail: '+52 55 1234 5678',
    });
  });

  it('reports a neutral not-connected state without manual-support copy', () => {
    const cases = [
      null,
      { provider: 'kapso', status: 'pending', display_phone: null },
      { provider: 'kapso', status: 'disconnected', display_phone: '+52 55 1234 5678' },
    ] as const;

    for (const connection of cases) {
      expect(whatsappCrmStatus(connection)).toEqual({
        kind: 'not_connected',
        tone: 'gray',
        label: 'Sin conectar',
        detail: null,
      });
    }
  });

  it('keeps test mode explicitly labeled', () => {
    expect(
      whatsappCrmStatus({
        provider: 'test',
        status: 'connected',
        display_phone: 'Modo prueba',
      }),
    ).toEqual({
      kind: 'test',
      tone: 'gray',
      label: 'Modo prueba',
      detail: 'Los mensajes no salen a WhatsApp.',
    });
  });
});
