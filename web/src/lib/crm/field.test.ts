import { describe, expect, it } from 'vitest';
import { fieldPatch, fieldSchema } from './field';

const patch = (input: unknown): unknown => fieldPatch(fieldSchema.parse(input));
const ok = (input: unknown): boolean => fieldSchema.safeParse(input).success;

describe('fieldSchema + fieldPatch', () => {
  it('maps each field to its column', () => {
    expect(patch({ field: 'name', value: ' Ana ' })).toEqual({ name: 'Ana' });
    expect(patch({ field: 'stage', value: 'cotizado' })).toEqual({ stage: 'cotizado' });
    expect(patch({ field: 'clientType', value: 'cliente' })).toEqual({ client_type: 'cliente' });
    expect(patch({ field: 'lines', value: ['autos', 'vida', 'autos'] })).toEqual({
      lines: ['autos', 'vida'],
    });
    expect(patch({ field: 'nextContactOn', value: '2026-12-01' })).toEqual({
      next_contact_on: '2026-12-01',
    });
    expect(patch({ field: 'policyNumber', value: ' GNP-1 ' })).toEqual({ policy_number: 'GNP-1' });
    expect(patch({ field: 'botPaused', value: true })).toEqual({ bot_paused: true });
  });

  it('cleans RFC, serial number and plates to uppercase without spaces', () => {
    expect(patch({ field: 'rfc', value: 'gamc 900101 ab1' })).toEqual({ rfc: 'GAMC900101AB1' });
    expect(patch({ field: 'rfc', value: 'ABC900101AB1' })).toEqual({ rfc: 'ABC900101AB1' });
    expect(patch({ field: 'vin', value: '3n1cn7ad5kl812345' })).toEqual({ vin: '3N1CN7AD5KL812345' });
    expect(patch({ field: 'plates', value: 'abc-123-d' })).toEqual({ plates: 'ABC-123-D' });
    expect(patch({ field: 'rfc', value: '' })).toEqual({ rfc: null });
  });

  it('refuses a malformed RFC or serial number', () => {
    expect(ok({ field: 'rfc', value: 'GAMC9001' })).toBe(false);
    expect(ok({ field: 'vin', value: '3N1CN7AD5KL81234' })).toBe(false); // 16
    expect(ok({ field: 'vin', value: '3N1CN7AD5KL81234O' })).toBe(false); // has O
  });

  it('turns empty dates and text into null', () => {
    expect(patch({ field: 'policyStartOn', value: '' })).toEqual({ policy_start_on: null });
    expect(patch({ field: 'coverage', value: '  ' })).toEqual({ coverage: null });
  });

  it('refuses unknown fields and values, bad dates and long text', () => {
    expect(ok({ field: 'bot_paused', value: true })).toBe(false);
    expect(ok({ field: 'botPaused', value: 'yes' })).toBe(false);
    expect(ok({ field: 'clientType', value: 'vip' })).toBe(false);
    expect(ok({ field: 'lines', value: ['barcos'] })).toBe(false);
    expect(ok({ field: 'nextContactOn', value: '01/12/2026' })).toBe(false);
    expect(ok({ field: 'policyNumber', value: 'x'.repeat(61) })).toBe(false);
    expect(ok({ field: 'coverage', value: 'x'.repeat(501) })).toBe(false);
  });
});
