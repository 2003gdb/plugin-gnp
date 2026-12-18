import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  FIELDS,
  fieldDef,
  isMore,
  isRequired,
  parseFieldValue,
  requiredError,
  showValue,
} from './portfolio-fields';
import {
  currentInsurer,
  patchPortfolio,
  policyStatus,
  policySubjectLabel,
  rowPolicy,
  stageFromPolicies,
} from './portfolio-types';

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

  it('upper-cases a CURP and refuses one with the wrong shape', () => {
    expect(parseFieldValue(def('contact', 'curp'), ' goma900215mdfrrn09 ')).toEqual({
      ok: true,
      value: 'GOMA900215MDFRRN09',
    });
    expect(parseFieldValue(def('contact', 'curp'), 'GOMA900215').ok).toBe(false);
    expect(parseFieldValue(def('contact', 'curp'), 'GOMA9002I5MDFRRN09').ok).toBe(false);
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
    expect(parseFieldValue(def('policy', 'payments_count'), '2.5').ok).toBe(false);
    expect(parseFieldValue(def('policy', 'net_premium'), '2.5').ok).toBe(true);
  });

  it('keeps numbers inside what their column accepts', () => {
    expect(parseFieldValue(def('vehicle', 'model_year'), '1899').ok).toBe(false);
    expect(parseFieldValue(def('vehicle', 'model_year'), '2027').ok).toBe(true);
    expect(parseFieldValue(def('contact', 'age'), '121').ok).toBe(false);
    expect(parseFieldValue(def('contact', 'age'), '-1').ok).toBe(false);
    expect(parseFieldValue(def('policy', 'payments_count'), '121').ok).toBe(false);
    expect(parseFieldValue(def('policy', 'total_premium'), '10000000000').ok).toBe(false);
    expect(parseFieldValue(def('policy', 'total_premium'), '-500').ok).toBe(true);
  });

  it('lists only columns the database function lets the portal edit', () => {
    // Compare this UI with the active canonical portal migrations in apps/web/supabase/migrations.
    const dir = new URL('../../../supabase/migrations/', import.meta.url);
    const sql =
      readdirSync(dir)
        .sort()
        .map((f) => readFileSync(new URL(f, dir), 'utf8'))
        .filter((text) => text.includes('function public.portfolio_editable'))
        .at(-1) ?? '';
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

describe('requiredError', () => {
  it('refuses to empty a column that cannot be null, and nothing else', () => {
    expect(requiredError(def('policy', 'cancelled'), '')).toBe('Elige sí o no.');
    expect(requiredError(def('policy', 'cancelled'), 'false')).toBeUndefined();
    expect(requiredError(def('vehicle', 'insured'), ' ')).toBe('Elige sí o no.');
    expect(requiredError(def('vehicle', 'origin'), '')).toBe('Elige una opción.');
    expect(requiredError(def('policy', 'insurer'), '')).toBe('Este dato no puede quedar vacío.');
    expect(requiredError(def('policy', 'special_authorization'), '')).toBeUndefined();
    expect(requiredError(def('contact', 'email'), '')).toBeUndefined();
  });

  it('marks only fields that exist', () => {
    const required = FIELDS.filter(isRequired).map((f) => `${f.entity}.${f.field}`);
    expect(required.sort()).toEqual([
      'contact.direct_contact',
      'contact.name',
      'policy.cancelled',
      'policy.insurer',
      'vehicle.insured',
      'vehicle.origin',
    ]);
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
    expect(showValue(def('policy', 'line'), 'vida')).toBe('Vida');
    expect(showValue(def('policy', 'line'), 'gastos_medicos')).toBe('Gastos médicos');
    expect(showValue(def('policy', 'cancelled'), false)).toBe('No');
    expect(showValue(def('policy', 'total_premium'), 1500)).toMatch(/1,500/);
    expect(showValue(def('contact', 'email'), null)).toBe('');
  });
});

describe('multi-line policy support without vehicle', () => {
  it('parses valid policy lines and rejects unknown values', () => {
    expect(parseFieldValue(def('policy', 'line'), 'vida')).toEqual({ ok: true, value: 'vida' });
    expect(parseFieldValue(def('policy', 'line'), 'gastos_medicos')).toEqual({
      ok: true,
      value: 'gastos_medicos',
    });
    expect(parseFieldValue(def('policy', 'line'), '')).toEqual({ ok: true, value: null });
    expect(parseFieldValue(def('policy', 'line'), 'desconocido').ok).toBe(false);
  });

  it('shows the line name instead of sin carro for Vida and GMM policies without a vehicle', () => {
    expect(policySubjectLabel({ line: 'vida' }, undefined)).toBe('Vida');
    expect(policySubjectLabel({ line: 'gastos_medicos' }, undefined)).toBe('Gastos médicos');
    expect(policySubjectLabel({ line: 'autos' }, 'Mazda 3 2022 ABC123')).toBe(
      'Mazda 3 2022 ABC123',
    );
    expect(policySubjectLabel({ line: 'autos' }, undefined)).toBe('Autos · sin carro');
    expect(policySubjectLabel({ line: null }, undefined)).toBe('sin carro');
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

describe('family', () => {
  it('shows the insurer of a current policy, or none', () => {
    const today = '2026-12-02';
    expect(
      currentInsurer([{ insurer: 'GNP', cancelled: false, end_on: '2027-01-01' }], today),
    ).toBe('GNP');
    expect(
      currentInsurer([{ insurer: 'GNP', cancelled: false, end_on: '2026-01-01' }], today),
    ).toBe(null);
    expect(currentInsurer([{ insurer: 'GNP', cancelled: true, end_on: '2027-01-01' }], today)).toBe(
      null,
    );
    expect(currentInsurer([], today)).toBe(null);
  });

  it('takes a whole age', () => {
    expect(parseFieldValue(def('contact', 'age'), '34')).toEqual({ ok: true, value: 34 });
    expect(parseFieldValue(def('contact', 'age'), '3.5').ok).toBe(false);
  });

  it('a relative edited in Familia changes in the group too', () => {
    const p = {
      person: { id: 'p1', updated_at: 't0' },
      group: { main: null, members: [{ id: 'm1', updated_at: 't0', age: 3 }] },
      vehicles: [],
      policies: [],
    };
    const next = patchPortfolio(p, {
      entity: 'contact',
      id: 'm1',
      field: 'age',
      value: 4,
      updatedAt: 't1',
    });
    expect(next.group.members).toEqual([{ id: 'm1', updated_at: 't1', age: 4 }]);
  });
});

describe('rowPolicy', () => {
  const p = (insurer: string, [start_on, end_on]: [string, string], cancelled = false) => ({
    insurer,
    start_on,
    end_on,
    cancelled,
    cancel_date: null,
    cancel_ot: null,
    policy_number: `${insurer}-${start_on}`,
    payment_frequency: 'MENSUAL',
  });
  it('shows the newest current policy and counts the other current ones', () => {
    const policies = [
      p('GNP', ['2025-01-01', '2026-01-01']),
      p('Quálitas', ['2026-03-01', '2027-03-01']),
      p('GNP', ['2026-05-01', '2027-05-01']),
      p('AXA', ['2026-06-01', '2027-06-01'], true),
    ];
    expect(rowPolicy(policies, '2026-12-02')).toEqual({
      insurer: 'GNP',
      end_on: '2027-05-01',
      number: 'GNP-2026-05-01',
      payment: 'MENSUAL',
      more: 1,
      possibleCancellation: false,
    });
    expect(rowPolicy([p('GNP', ['2025-01-01', '2026-01-01'])], '2026-12-02')).toBeNull();
  });
  it('derives the stage using valid coverage and keeps the last day active', () => {
    const today = '2026-12-02';
    const active = p('GNP', ['2025-12-02', today]);
    const possibleCancellation = { ...active, cancel_ot: 'OT123' };
    expect(stageFromPolicies([], today)).toBe('prospecto');
    expect(stageFromPolicies([possibleCancellation], today)).toBe('antiguo_cliente');
    expect(stageFromPolicies([active, possibleCancellation], today)).toBe('cliente');
    expect(stageFromPolicies([active], '2026-12-03')).toBe('antiguo_cliente');
  });

  it('marks an O.T. as a possible cancellation and skips confirmed cancellations', () => {
    const proposed = { ...p('GNP', ['2026-05-01', '2027-05-01']), cancel_ot: 'OT123' };
    const confirmed = { ...p('AXA', ['2026-06-01', '2027-06-01']), cancel_date: '2026-08-01' };
    expect(rowPolicy([proposed, confirmed], '2026-12-02')).toMatchObject({
      insurer: 'GNP',
      more: 0,
      possibleCancellation: true,
    });
  });

  it('includes Cobranza-only policies with end_on = null while prioritizing dated current policies', () => {
    const cobranzaOnly = {
      insurer: 'GNP',
      start_on: null,
      end_on: null,
      cancelled: false,
      cancel_date: null,
      cancel_ot: null,
      policy_number: '0000999888',
      payment_frequency: null,
    };
    const cancelledUndated = { ...cobranzaOnly, cancelled: true, policy_number: '0000000001' };
    expect(rowPolicy([cobranzaOnly, cancelledUndated], '2026-12-02')).toEqual({
      insurer: 'GNP',
      end_on: null,
      number: '0000999888',
      payment: null,
      more: 0,
      possibleCancellation: false,
    });
    const dated = p('Quálitas', ['2026-03-01', '2027-03-01']);
    expect(rowPolicy([cobranzaOnly, dated], '2026-12-02')).toEqual({
      insurer: 'Quálitas',
      end_on: '2027-03-01',
      number: 'Quálitas-2026-03-01',
      payment: 'MENSUAL',
      more: 1,
      possibleCancellation: false,
    });
  });
});

describe('patchPortfolio', () => {
  it('changes one field of one row and its stamp, nothing else', () => {
    const p = {
      person: { id: 'p1', updated_at: 't0', notes: null },
      group: { main: null, members: [{ id: 'm1', updated_at: 't0', age: 3 }] },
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
