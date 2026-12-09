import { describe, expect, it } from 'vitest';
import { engineSidebarStatus } from './engine-status';
const live = {
  provider: 'kapso' as const,
  status: 'connected' as const,
  display_phone: 'Número sintético',
};
describe('CRM-01 · sidebar reports motor configuration without claiming delivery', () => {
  it('distinguishes unavailable settings from disabled or enabled configuration', () => {
    expect(engineSidebarStatus(null, live).title).toBe('Estado no disponible');
    expect(engineSidebarStatus(false, live).title).toBe('Asistente deshabilitado');
    expect(engineSidebarStatus(true, live).title).toBe('Asistente habilitado');
  });
  it('labels test connections explicitly and shows neutral status when WhatsApp is not connected', () => {
    expect(engineSidebarStatus(true, { ...live, provider: 'test' })).toEqual({
      tone: 'gray',
      title: 'Modo prueba',
      detail: 'No envía mensajes a WhatsApp',
    });
    expect(engineSidebarStatus(true, null)).toEqual({
      tone: 'gray',
      title: 'WhatsApp sin conectar',
      detail: null,
    });
    expect(engineSidebarStatus(false, { ...live, status: 'pending' })).toEqual({
      tone: 'gray',
      title: 'WhatsApp sin conectar',
      detail: null,
    });
  });
});
