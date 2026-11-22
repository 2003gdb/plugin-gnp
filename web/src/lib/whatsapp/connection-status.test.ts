import { describe, expect, it } from 'vitest';
import {
  canStartConnection,
  connectionReasonText,
  parseKapsoProjectEvent,
  toE164,
} from './connection-status.ts';

describe('canStartConnection', () => {
  it('hides the connect buttons while the number works', () => {
    expect(canStartConnection('connected')).toBe(false);
  });

  it.each([['pending'], ['disconnected'], [null], [undefined]])(
    'offers them when the status is %s',
    (status) => {
      expect(canStartConnection(status)).toBe(true);
    },
  );
});

describe('parseKapsoProjectEvent', () => {
  it("disconnected event carries Meta's reason", () => {
    const body = {
      event: 'whatsapp.phone_number.disconnected',
      phone_number_id: '123',
      disconnection: { reason: 'primary_inactivity', initiated_by: 'system' },
    };
    expect(parseKapsoProjectEvent('whatsapp.phone_number.disconnected', body)).toStrictEqual({
      phoneNumberIds: ['123'],
      status: 'disconnected',
      reason: 'primary_inactivity',
    });
    expect(connectionReasonText('primary_inactivity')).toBe(
      'No abriste WhatsApp Business en tu celular en unos 14 días.',
    );
  });

  it('disconnected without a reason still disconnects', () => {
    const change = parseKapsoProjectEvent(null, {
      event: 'whatsapp.phone_number.disconnected',
      phone_number_id: '123',
      disconnection: { reason: null },
    });
    expect(change).toStrictEqual({
      phoneNumberIds: ['123'],
      status: 'disconnected',
      reason: 'disconnected',
    });
    expect(connectionReasonText('disconnected')).toBe(null);
  });

  it('reconnected and account events', () => {
    expect(
      parseKapsoProjectEvent('whatsapp.phone_number.reconnected', { phone_number_id: '123' }),
    ).toStrictEqual({
      phoneNumberIds: ['123'],
      status: 'connected',
      reason: null,
    });
    const account = { phone_numbers: [{ id: '1', display_phone_number: '+52' }, { id: '2' }] };
    expect(parseKapsoProjectEvent('whatsapp.account.disabled', account)).toStrictEqual({
      phoneNumberIds: ['1', '2'],
      status: 'disconnected',
      reason: 'account_disabled',
    });
    expect(parseKapsoProjectEvent('whatsapp.account.restricted', account)?.status).toStrictEqual(
      null,
    );
  });

  it('unknown events or missing numbers are ignored', () => {
    expect(parseKapsoProjectEvent('whatsapp.phone_number.created', { phone_number_id: '1' })).toBe(
      null,
    );
    expect(parseKapsoProjectEvent('whatsapp.phone_number.disconnected', {})).toBe(null);
    expect(parseKapsoProjectEvent('whatsapp.account.disabled', { phone_numbers: [] })).toBe(null);
    expect(parseKapsoProjectEvent(null, 'x')).toBe(null);
  });
});

describe('toE164', () => {
  it('reconnect number in E.164', () => {
    expect(toE164('+52 55 1234 5678')).toBe('+525512345678');
    expect(toE164('Modo prueba')).toBe(null);
    expect(toE164(null)).toBe(null);
  });
});
