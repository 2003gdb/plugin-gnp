import { afterEach, describe, expect, it, vi } from 'vitest';
import { logger, redact } from './logger.ts';

describe('redact', () => {
  it('replaces values under keys that can hold personal data', () => {
    expect(
      redact({ body: 'Hola, soy Ana', contactName: 'Ana', wa_id: '5215512345678', agentId: 'a1' }),
    ).toEqual({
      body: '[redacted]',
      contactName: '[redacted]',
      wa_id: '[redacted]',
      agentId: 'a1',
    });
  });

  it('masks emails and phone-like digit runs inside other strings', () => {
    expect(redact('Kapso 400 for ana@example.com at +52 55 1234 5678')).toBe(
      'Kapso 400 for [redacted] at [redacted]',
    );
  });

  it('keeps an error name and a masked message', () => {
    expect(redact(new Error('no row for ana@example.com'))).toEqual({
      name: 'Error',
      message: 'no row for [redacted]',
    });
  });

  it('walks nested objects and arrays', () => {
    expect(redact({ items: [{ phone: '5512345678', status: 'sent' }] })).toEqual({
      items: [{ phone: '[redacted]', status: 'sent' }],
    });
  });
});

describe('logger', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('writes one JSON line without the personal data', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    logger.error('send_failed', { agentId: 'a1', text: 'mi tarjeta es 4111 1111 1111 1111' });
    const line: unknown = spy.mock.calls[0]?.[0];
    expect(typeof line).toBe('string');
    expect(line).not.toContain('4111');
    const parsed: unknown = JSON.parse(String(line));
    expect(parsed).toMatchObject({
      level: 'error',
      event: 'send_failed',
      agentId: 'a1',
      text: '[redacted]',
    });
  });
});
