import { describe, expect, it } from 'vitest';
import { assistantStatus } from './assistant-status';

const live = { provider: 'kapso', status: 'connected', display_phone: '+52 55 1234 5678' } as const;

describe('assistantStatus', () => {
  it('is active with the number when connected and on', () => {
    expect(assistantStatus(true, live)).toEqual({
      tone: 'green',
      title: 'Asistente activo',
      detail: '+52 55 1234 5678',
    });
  });

  it('is paused when the agent turned the bot off', () => {
    expect(assistantStatus(false, live).tone).toBe('gray');
    expect(assistantStatus(false, live).title).toBe('Asistente en pausa');
  });

  it('is red when the number dropped or was never connected', () => {
    expect(assistantStatus(true, { ...live, status: 'disconnected' }).tone).toBe('red');
    expect(assistantStatus(true, null).tone).toBe('red');
  });

  it('shows a test account like a connected one, whatever the status', () => {
    const test = {
      provider: 'test',
      status: 'disconnected',
      display_phone: 'Modo prueba',
    } as const;
    expect(assistantStatus(true, test)).toEqual({
      tone: 'green',
      title: 'Asistente activo',
      detail: null,
    });
  });
});
