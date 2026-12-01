import { describe, expect, it } from 'vitest';
import { fieldPatch, fieldSchema } from './field';
const STAMP = '2026-11-29T12:00:00.123456+00:00';
const input = (field: string, value: unknown) => ({
  field,
  value,
  expectedUpdatedAt: STAMP,
});
describe('directory metadata authority', () => {
  it('keeps commercial relationship, interests and agenda alias apart from case facts', () => {
    expect(fieldPatch(fieldSchema.parse(input('name', ' Agenda Ana ')))).toEqual({
      name: 'Agenda Ana',
    });
    expect(fieldPatch(fieldSchema.parse(input('clientType', 'cliente')))).toEqual({
      client_type: 'cliente',
    });
    expect(fieldPatch(fieldSchema.parse(input('lines', ['autos', 'vida', 'autos'])))).toEqual({
      lines: ['autos', 'vida'],
    });
  });
  it.each([
    'stage',
    'botPaused',
    'rfc',
    'vin',
    'plates',
    'policyNumber',
    'policyStartOn',
    'coverage',
    'data',
    'nombre',
    'codigo_postal',
    'persona.nombre',
  ])('refuses legacy or canonical writer %s', (field) => {
    expect(fieldSchema.safeParse(input(field, 'changed')).success).toBe(false);
  });
  it('requires a precise revision and refuses injected authority or extra fields', () => {
    expect(fieldSchema.safeParse({ field: 'name', value: 'Ana' }).success).toBe(false);
    expect(fieldSchema.safeParse({ ...input('name', 'Ana'), agent_id: 'other' }).success).toBe(
      false,
    );
    expect(
      fieldSchema.safeParse({ ...input('name', 'Ana'), expectedUpdatedAt: 'yesterday' }).success,
    ).toBe(false);
    expect(fieldSchema.parse(input('name', 'Ana')).expectedUpdatedAt).toBe(STAMP);
  });
  it('preserves valid calendar days, leap days and explicit clearing', () => {
    expect(fieldPatch(fieldSchema.parse(input('nextContactOn', '2028-02-29')))).toEqual({
      next_contact_on: '2028-02-29',
    });
    expect(fieldPatch(fieldSchema.parse(input('nextContactOn', '')))).toEqual({
      next_contact_on: null,
    });
  });
  it.each([
    '0000-01-01',
    '2026-02-29',
    '2026-02-30',
    '2026-04-31',
    '2026-13-01',
    '2026-01-32',
    '29/11/2026',
  ])('does not normalize invalid day %s into a different date', (value) => {
    expect(fieldSchema.safeParse(input('nextContactOn', value)).success).toBe(false);
  });
  it('refuses unknown commercial codes and oversized labels', () => {
    expect(fieldSchema.safeParse(input('clientType', 'asegurado')).success).toBe(false);
    expect(fieldSchema.safeParse(input('lines', ['barcos'])).success).toBe(false);
    expect(fieldSchema.safeParse(input('name', 'a'.repeat(81))).success).toBe(false);
  });
});
