import { describe, expect, it } from 'vitest';
import type { PortfolioState } from '@/lib/crm/carrier-status';
import { groupPolicies, policyHeading, type GroupablePolicy } from './policy-grouping';

const ME = 'c-me';

function policy(id: string, state: PortfolioState, contratanteId: string): GroupablePolicy {
  return {
    id,
    cancelled: false,
    end_on: '2027-06-01',
    people: [{ contact_id: contratanteId, role: 'contratante', name: 'Synthetic' }],
    carrier_state: { state, urgencyDays: null, urgencyReason: null, reasonDetail: null },
    carrier_receipts: [],
  };
}

describe('groupPolicies', () => {
  it('puts cancelled in their own group, then family by contratante, else own', () => {
    const groups = groupPolicies({
      policies: [
        policy('own', 'bien', ME),
        policy('family', 'bien', 'c-spouse'),
        policy('cancelled-family', 'cancelada', 'c-spouse'),
      ],
      personId: ME,
      today: '2026-12-13',
      followupsByPolicy: new Map(),
    });
    expect(groups.own.map((p) => p.id)).toEqual(['own']);
    expect(groups.family.map((p) => p.id)).toEqual(['family']);
    expect(groups.cancelled.map((p) => p.id)).toEqual(['cancelled-family']);
  });
});

describe('policyHeading', () => {
  const me = { contact_id: ME, role: 'contratante', name: 'Juan Pérez' };
  const spouse = { contact_id: 'c-spouse', role: 'asegurado', name: 'María Pérez' };
  const heading = (
    line: string | null,
    people: GroupablePolicy['people'],
    car?: { vehicle: string; model: string | null },
  ): string => policyHeading({ line, vehicle_id: car?.vehicle ?? null, people }, ME, car?.model);

  it('names the car of an Autos policy, or keeps the ramo when the model is unclear', () => {
    expect(heading('autos', [me], { vehicle: 'v1', model: 'VW Jetta' })).toBe('VW Jetta');
    expect(heading(null, [me], { vehicle: 'v1', model: 'VW Jetta' })).toBe('VW Jetta');
    expect(heading('autos', [me], { vehicle: 'v1', model: null })).toBe('Autos');
  });

  it('names the covered person of Vida and Gastos médicos when it is someone else', () => {
    expect(heading('vida', [me, spouse])).toBe('María Pérez');
    expect(heading('gastos_medicos', [me, spouse])).toBe('María Pérez');
  });

  it('keeps the ramo when nobody was picked or the client covers themselves', () => {
    expect(heading('vida', [me])).toBe('Vida');
    expect(heading('gastos_medicos', [me, { ...me, role: 'asegurado' }])).toBe('Gastos médicos');
  });

  it('keeps the ramo of other lines', () => {
    expect(heading('hogar', [me, spouse])).toBe('Hogar');
  });
});
