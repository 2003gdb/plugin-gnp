import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FIELDS, fieldDef, isMore, parseFieldValue, showValue } from './portfolio-fields';
import { patchPortfolio, policyStatus } from './portfolio-types';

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

  it('takes whole numbers only for counts', () => {
    expect(parseFieldValue(def('contact', 'children_count'), '2')).toEqual({ ok: true, value: 2 });
    expect(parseFieldValue(def('contact', 'children_count'), '2.5').ok).toBe(false);
    expect(parseFieldValue(def('policy', 'net_premium'), '2.5').ok).toBe(true);
  });

  it('lists only columns the database function lets the portal edit', () => {
    const sql = readFileSync(
      new URL('../../../supabase/migrations/20261203025423_client_profile.sql', import.meta.url),
      'utf8',
    );
    for (const entity of ['contact', 'vehicle', 'policy'] as const) {
      const list =
        new RegExp(`when '${entity}' then array\\[([^\\]]+)\\]`, 'u').exec(sql)?.[1] ?? '';
      const editable = new Set([...list.matchAll(/'([a-z_0-9]+)'/gu)].map((m) => m[1]));
      const missing = FIELDS.filter((f) => f.entity === entity && !editable.has(f.field));
      expect(missing.map((f) => f.field)).toEqual([]);
    }
  });

  it('only lists columns the database lets the portal edit', () => {
    const db = new Set(['contact', 'vehicle', 'policy']);
    expect(FIELDS.every((f) => db.has(f.entity))).toBe(true);
    expect(FIELDS.some((f) => f.field === 'agent_id' || f.field === 'id')).toBe(false);
  });
});

describe('isMore', () => {
  it("hides what César's Excel does not have behind ⋯", () => {
    expect(isMore(def('contact', 'pep'))).toBe(true);
    expect(isMore(def('vehicle', 'origin'))).toBe(true);
    expect(isMore(def('contact', 'rfc'))).toBe(false);
    expect(isMore(def('vehicle', 'plates'))).toBe(false);
    expect(isMore(def('policy', 'total_premium'))).toBe(false);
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

describe('policy status', () => {
  it('reads the status from the dates unless César cancelled it', () => {
    expect(policyStatus({ cancelled: false, end_on: '2027-01-01' }, '2026-12-02')).toBe('vigente');
    expect(policyStatus({ cancelled: false, end_on: '2026-01-01' }, '2026-12-02')).toBe('vencida');
    expect(policyStatus({ cancelled: true, end_on: '2027-01-01' }, '2026-12-02')).toBe('cancelada');
    expect(policyStatus({ cancelled: false, end_on: null }, '2026-12-02')).toBe('sin fecha');
  });
});

describe('patchPortfolio', () => {
  it('changes one field of one row and its stamp, nothing else', () => {
    const p = {
      person: { id: 'p1', updated_at: 't0', notes: null },
      vehicles: [
        { id: 'v1', updated_at: 't0', plates: 'AAA' },
        { id: 'v2', updated_at: 't0', plates: 'BBB' },
      ],
      policies: [],
    };
    const next = patchPortfolio(p, {
      entity: 'vehicle',
      id: 'v2',
      field: 'plates',
      value: 'CCC',
      updatedAt: 't1',
    });
    expect(next).toEqual({
      ...p,
      vehicles: [p.vehicles[0], { id: 'v2', updated_at: 't1', plates: 'CCC' }],
    });
    expect(p.vehicles[1]?.plates).toBe('BBB');
  });
});
