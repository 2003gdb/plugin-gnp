import { describe, expect, it } from 'vitest';
import { FIELDS, fieldDef, parseFieldValue, showValue } from './portfolio-fields';
import { missingToQuote, policyStatus } from './portfolio-types';

const def = (entity: 'contact' | 'vehicle' | 'policy', field: string) => {
  const d = fieldDef(entity, field);
  if (d === undefined) throw new Error(`no field ${field}`);
  return d;
};

describe('parseFieldValue', () => {
  it('upper-cases RFC, serie and placas, and an empty input clears the field', () => {
    expect(parseFieldValue(def('contact', 'rfc'), ' pela800101ab1 ')).toEqual({
      ok: true,
      value: 'PELA800101AB1',
    });
    expect(parseFieldValue(def('vehicle', 'plates'), 'abc-123')).toEqual({
      ok: true,
      value: 'ABC-123',
    });
    expect(parseFieldValue(def('contact', 'email'), '')).toEqual({ ok: true, value: null });
  });

  it('refuses what the column cannot hold', () => {
    expect(parseFieldValue(def('contact', 'rfc'), 'X'.repeat(14)).ok).toBe(false);
    expect(parseFieldValue(def('contact', 'birth_date'), '31/12/1990').ok).toBe(false);
    expect(parseFieldValue(def('contact', 'gender'), 'otro').ok).toBe(false);
    expect(parseFieldValue(def('policy', 'total_premium'), 'mucho').ok).toBe(false);
  });

  it('reads money, dates and yes/no', () => {
    expect(parseFieldValue(def('policy', 'total_premium'), '$15,763.50')).toEqual({
      ok: true,
      value: 15763.5,
    });
    expect(parseFieldValue(def('policy', 'end_on'), '2027-03-01')).toEqual({
      ok: true,
      value: '2027-03-01',
    });
    expect(parseFieldValue(def('policy', 'cancelled'), 'true')).toEqual({ ok: true, value: true });
  });

  it('only lists columns the database lets the portal edit', () => {
    const db = new Set(['contact', 'vehicle', 'policy']);
    expect(FIELDS.every((f) => db.has(f.entity))).toBe(true);
    expect(FIELDS.some((f) => f.field === 'agent_id' || f.field === 'id')).toBe(false);
  });
});

describe('showValue', () => {
  it('shows options by label and payments as money', () => {
    expect(showValue(def('vehicle', 'origin'), 'residentes')).toBe('Vehículos residentes');
    expect(showValue(def('policy', 'cancelled'), false)).toBe('No');
    expect(showValue(def('policy', 'total_premium'), 1500)).toMatch(/1,500/);
    expect(showValue(def('contact', 'email'), null)).toBe('');
  });
});

describe('policy status and what is missing to quote', () => {
  it('reads the status from the dates unless César cancelled it', () => {
    expect(policyStatus({ cancelled: false, end_on: '2027-01-01' }, '2026-12-02')).toBe('vigente');
    expect(policyStatus({ cancelled: false, end_on: '2026-01-01' }, '2026-12-02')).toBe('vencida');
    expect(policyStatus({ cancelled: true, end_on: '2027-01-01' }, '2026-12-02')).toBe('cancelada');
    expect(policyStatus({ cancelled: false, end_on: null }, '2026-12-02')).toBe('sin fecha');
  });

  it('names what GNP needs and the person or their car lacks', () => {
    const person = {
      id: 'p1',
      rfc: 'PELA800101',
      birth_date: null,
      gender: null,
      person_type: 'fisica',
      postal_code: '06600',
    };
    const car = { contact_id: 'p1', insured: true, vehicle_type: null, vin: 'SHORT' };
    const missing = missingToQuote({ person, vehicles: [car] });
    expect(missing).toEqual([
      'homoclave del RFC',
      'fecha de nacimiento',
      'género',
      'tipo de vehículo',
      'serie completa (17)',
    ]);
  });
});
