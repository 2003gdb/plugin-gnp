import { createHmac } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { readRawBody, verifyKapsoSignature } from './kapso-signature.ts';
import { parseKapsoDelivery, parseKapsoEvent } from './kapso-webhook.ts';

const received = {
  phone_number_id: '123456',
  message: {
    id: 'wamid.IN1',
    type: 'text',
    from: '5215512345678',
    text: { body: 'Hola, quiero cotizar' },
    kapso: { direction: 'inbound', content: 'Hola, quiero cotizar' },
  },
  conversation: { contact_name: 'Juan Pérez', phone_number: '5215512345678' },
};

describe('Kapso webhook', () => {
  it('received text becomes an inbound message', () => {
    expect(parseKapsoEvent('whatsapp.message.received', received)).toStrictEqual({
      kind: 'inbound',
      msg: {
        phoneNumberId: '123456',
        from: '5215512345678',
        text: 'Hola, quiero cotizar',
        kind: 'text',
        contactName: 'Juan Pérez',
        providerMessageId: 'wamid.IN1',
      },
    });
  });

  function inbound(message: Record<string, unknown>) {
    const event = parseKapsoEvent('whatsapp.message.received', {
      ...received,
      message: {
        id: 'wamid.X',
        from: '5215512345678',
        kapso: { direction: 'inbound' },
        ...message,
      },
    });
    return event?.kind === 'inbound' ? { text: event.msg.text, kind: event.msg.kind } : event;
  }

  it('photos, audio and other media become notes the bot never reads', () => {
    expect(inbound({ type: 'image', image: { caption: 'Mi tarjeta' } })).toStrictEqual({
      text: '[Foto] Mi tarjeta',
      kind: 'media',
    });
    expect(inbound({ type: 'image', image: {} })).toStrictEqual({ text: '[Foto]', kind: 'media' });
    expect(
      inbound({
        type: 'audio',
        audio: {},
        kapso: { direction: 'inbound', transcript: { text: 'Es un Versa 2020' } },
      }),
    ).toStrictEqual({ text: '[Audio] Es un Versa 2020', kind: 'media' });
    expect(inbound({ type: 'document', document: { filename: 'poliza.pdf' } })).toStrictEqual({
      text: '[Documento] poliza.pdf',
      kind: 'media',
    });
    expect(inbound({ type: 'sticker', sticker: {} })).toStrictEqual({
      text: '[Sticker]',
      kind: 'media',
    });
    expect(inbound({ type: 'location', location: { name: 'Casa' } })).toStrictEqual({
      text: '[Ubicación] Casa',
      kind: 'media',
    });
    expect(inbound({ type: 'unsupported' })).toStrictEqual({
      text: '[Mensaje no compatible]',
      kind: 'media',
    });
  });

  it('button and list taps are text for the bot; reactions are dropped', () => {
    expect(
      inbound({
        type: 'interactive',
        interactive: { type: 'button_reply', button_reply: { id: '1', title: 'Sí' } },
      }),
    ).toStrictEqual({
      text: 'Sí',
      kind: 'text',
    });
    expect(
      inbound({ type: 'button', button: { text: 'Cotizar', payload: 'cotizar' } }),
    ).toStrictEqual({
      text: 'Cotizar',
      kind: 'text',
    });
    expect(inbound({ type: 'reaction', reaction: { emoji: '👍' } })).toBe(null);
  });

  it('chats imported when the agent connected are never answered', () => {
    expect(
      inbound({
        type: 'text',
        text: { body: 'hola' },
        kapso: { direction: 'inbound', origin: 'history_sync' },
      }),
    ).toBe(null);
  });

  it('failed delivery becomes a plain Spanish reason', () => {
    const body = {
      phone_number_id: '123456',
      message: {
        id: 'wamid.OUT9',
        type: 'text',
        kapso: {
          direction: 'outbound',
          status: 'failed',
          statuses: [
            { status: 'sent' },
            { status: 'failed', errors: [{ code: 131047, title: 'Re-engagement message' }] },
          ],
        },
      },
    };
    expect(parseKapsoEvent('whatsapp.message.failed', body)).toStrictEqual({
      kind: 'failed',
      failure: {
        providerMessageId: 'wamid.OUT9',
        error:
          'Pasaron más de 24 horas desde el último mensaje del cliente. WhatsApp no deja responder hasta que vuelva a escribir.',
      },
    });
  });

  it('message typed in the WhatsApp Business app becomes an agent echo', () => {
    const body = {
      phone_number_id: '123456',
      message: {
        id: 'wamid.OUT1',
        type: 'text',
        to: '5215512345678',
        text: { body: 'Hola Juan, te marco en 5 minutos' },
        kapso: {
          direction: 'outbound',
          origin: 'business_app',
          content: 'Hola Juan, te marco en 5 minutos',
        },
      },
      conversation: { phone_number: '5215512345678' },
    };
    expect(parseKapsoEvent('whatsapp.message.sent', body)).toStrictEqual({
      kind: 'echo',
      echo: {
        phoneNumberId: '123456',
        to: '5215512345678',
        text: 'Hola Juan, te marco en 5 minutos',
        providerMessageId: 'wamid.OUT1',
      },
    });
  });

  it('message sent through the API is not an echo', () => {
    const body = {
      phone_number_id: '123456',
      message: {
        id: 'wamid.OUT2',
        type: 'text',
        to: '5215512345678',
        text: { body: 'Hola' },
        kapso: { direction: 'outbound', origin: 'cloud_api' },
      },
    };
    expect(parseKapsoEvent('whatsapp.message.sent', body)).toBe(null);
  });

  it('other events, missing header and batches are ignored', () => {
    expect(parseKapsoEvent('whatsapp.message.delivered', received)).toBe(null);
    expect(parseKapsoEvent(null, received)).toBe(null);
    expect(parseKapsoEvent('whatsapp.message.received', { batch: true, data: [received] })).toBe(
      null,
    );
    expect(parseKapsoEvent('whatsapp.message.received', 'not json')).toBe(null);
  });

  it('buffered delivery yields every message in the batch', () => {
    const events = parseKapsoDelivery('whatsapp.message.received', {
      batch: true,
      data: [received, received],
    });
    expect(events.length).toBe(2);
    expect(events[0]?.kind).toBe('inbound');
    expect(parseKapsoDelivery('whatsapp.message.received', received).length).toStrictEqual(1);
  });

  it('a message with only a BSUID is dropped and logged, never silently', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const bsuidOnly = {
      phone_number_id: '123456',
      message: {
        id: 'wamid.BSUID1',
        type: 'text',
        business_scoped_user_id: 'MX.123',
        text: { body: 'Hola' },
        kapso: { direction: 'inbound', content: 'Hola' },
      },
      conversation: { contact_name: 'Ana' },
    };
    expect(parseKapsoEvent('whatsapp.message.received', bsuidOnly)).toBeNull();
    const line = String(warn.mock.calls[0]?.[0]);
    expect(line).toContain('kapso_inbound_without_phone');
    expect(line).toContain('"hasBsuid":true');
    warn.mockRestore();
  });

  it('signature matches HMAC SHA256 hex of the raw body', () => {
    const raw = new TextEncoder().encode(JSON.stringify(received));
    const good = createHmac('sha256', 's3cret').update(raw).digest('hex');
    expect(verifyKapsoSignature(raw, good, 's3cret')).toBe(true);
    expect(verifyKapsoSignature(new Uint8Array([...raw, 32]), good, 's3cret')).toBe(false);
    expect(verifyKapsoSignature(raw, 'short', 's3cret')).toBe(false);
    expect(verifyKapsoSignature(raw, null, 's3cret')).toBe(false);
  });

  it('readRawBody keeps the exact bytes, accents and emoji included', async () => {
    const body = JSON.stringify({ text: 'Cotización 🚗 para José' });
    const bytes = new TextEncoder().encode(body);
    const signature = createHmac('sha256', 's3cret').update(bytes).digest('hex');
    const raw = await readRawBody(new Request('https://x.test', { method: 'POST', body: bytes }));
    expect(raw.text).toBe(body);
    expect(verifyKapsoSignature(raw.bytes, signature, 's3cret')).toBe(true);
  });
});
