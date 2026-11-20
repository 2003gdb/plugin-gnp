import { describe, expect, it } from 'vitest';
import { customerId, isValidKey, parseJotformMessage } from './request.ts';

const JSON_TYPE = 'application/json';
const FORM_TYPE = 'application/x-www-form-urlencoded; charset=utf-8';

describe('parseJotformMessage', () => {
  it('reads a JSON body', () => {
    const raw = JSON.stringify({ agent: 'carlos', from: '+52 55 1234 5678', text: ' Hola ' });
    expect(parseJotformMessage(JSON_TYPE, raw)).toEqual({
      agent: 'carlos',
      from: '+52 55 1234 5678',
      text: 'Hola',
    });
  });

  it('reads a form body', () => {
    const raw = 'agent=erick-morales&from=5215512345678&text=Quiero+cotizar&name=Ana';
    expect(parseJotformMessage(FORM_TYPE, raw)).toEqual({
      agent: 'erick-morales',
      from: '5215512345678',
      text: 'Quiero cotizar',
      name: 'Ana',
    });
  });

  it('reads JSON when no content type came', () => {
    const raw = JSON.stringify({ agent: 'carlos', from: 'abc', text: 'Hola' });
    expect(parseJotformMessage(null, raw)?.text).toBe('Hola');
  });

  it('drops an empty name', () => {
    const raw = JSON.stringify({ agent: 'carlos', from: 'abc', text: 'Hola', name: ' ' });
    expect(parseJotformMessage(JSON_TYPE, raw)).toEqual({
      agent: 'carlos',
      from: 'abc',
      text: 'Hola',
    });
  });

  it.each([
    ['a missing text', { agent: 'carlos', from: 'abc' }],
    ['an empty text', { agent: 'carlos', from: 'abc', text: '  ' }],
    ['a missing sender', { agent: 'carlos', text: 'Hola' }],
    ['a slug with other characters', { agent: 'Carlos Gálvez', from: 'abc', text: 'Hola' }],
    ['a text that is too long', { agent: 'carlos', from: 'abc', text: 'a'.repeat(2001) }],
  ])('rejects %s', (_case, body) => {
    expect(parseJotformMessage(JSON_TYPE, JSON.stringify(body))).toBeNull();
  });

  it('rejects a body that is not JSON', () => {
    expect(parseJotformMessage(JSON_TYPE, 'hola')).toBeNull();
  });
});

describe('customerId', () => {
  it('keeps only the digits of a phone', () => {
    expect(customerId('+52 (55) 1234-5678')).toBe('525512345678');
  });

  it('leaves any other id as it came', () => {
    expect(customerId('conv_3c1d')).toBe('conv_3c1d');
  });
});

describe('isValidKey', () => {
  it('accepts the same key', () => {
    expect(isValidKey('s3cret', 's3cret')).toBe(true);
  });

  it.each([
    ['a different key', 'other!', 's3cret'],
    ['a key of another length', 's3cre', 's3cret'],
    ['no key', null, 's3cret'],
    ['an empty expected key', '', ''],
  ])('rejects %s', (_case, given, expected) => {
    expect(isValidKey(given, expected)).toBe(false);
  });
});
