import { describe, expect, it } from 'vitest';
import {
  availableOpportunities,
  clientOpportunities,
  isActivePolicy,
  isOpportunity,
  rankOpportunities,
  type IndexedClient,
  type OpportunityPerson,
  type OpportunityPolicy,
  type OpportunityRelative,
} from './opportunities';

const TODAY = '2026-12-19';

function policy(overrides: Partial<OpportunityPolicy> = {}): OpportunityPolicy {
  return {
    line: 'autos',
    vehicle_id: null,
    cancelled: false,
    cancel_date: null,
    end_on: '2027-06-01',
    renewal_policy_number: null,
    carrierCancelled: false,
    ...overrides,
  };
}

function person(overrides: Partial<OpportunityPerson> = {}): OpportunityPerson {
  const contracted = overrides.contracted ?? [];
  return {
    age: null,
    marital_status: null,
    medical_service: null,
    income_range: null,
    contracted,
    covered: contracted,
    vehicles: [],
    ...overrides,
  };
}

function relative(overrides: Partial<OpportunityRelative> = {}): OpportunityRelative {
  return { relationship: 'pareja', economic_dependent: null, covered: [], ...overrides };
}

const matches = (p: OpportunityPerson, relatives: OpportunityRelative[] = []): string[] =>
  [...clientOpportunities(p, relatives, TODAY).matches].sort();

describe('isActivePolicy', () => {
  it('counts a policy without end date, not one cancelled or expired', () => {
    expect(isActivePolicy(policy({ end_on: null }), TODAY)).toBe(true);
    expect(isActivePolicy(policy({ end_on: TODAY }), TODAY)).toBe(true);
    expect(isActivePolicy(policy({ end_on: '2026-12-18' }), TODAY)).toBe(false);
    expect(isActivePolicy(policy({ cancelled: true }), TODAY)).toBe(false);
    expect(isActivePolicy(policy({ cancel_date: '2026-11-01' }), TODAY)).toBe(false);
    expect(isActivePolicy(policy({ carrierCancelled: true }), TODAY)).toBe(false);
  });
});

describe('clientOpportunities', () => {
  it('a prospect with nothing lacks GMM and Vida', () => {
    expect(matches(person())).toEqual(['sin_gmm', 'sin_vida']);
  });

  it('GMM or Vida in force, in any role, closes that gap', () => {
    const covered = [policy({ line: 'gastos_medicos' }), policy({ line: 'vida' })];
    expect(matches(person({ covered }))).toEqual([]);
  });

  it('an expired GMM still leaves the gap', () => {
    const covered = [policy({ line: 'gastos_medicos', end_on: '2026-01-01' })];
    expect(matches(person({ covered }))).toContain('sin_gmm');
  });

  it('finds a partner or child without any policy in force', () => {
    const insured = relative({ relationship: 'hijo', covered: [policy({ line: 'vida' })] });
    expect(matches(person(), [relative()])).toContain('pareja');
    expect(matches(person(), [insured])).not.toContain('hijos');
    expect(matches(person(), [relative({ relationship: 'hijo' })])).toContain('hijos');
    expect(matches(person(), [relative({ relationship: 'otro' })])).not.toContain('pareja');
  });

  it('finds a car with no policy in force', () => {
    const insured = { policies: [policy({ vehicle_id: 'v1' })] };
    const lapsed = { policies: [policy({ vehicle_id: 'v2', cancelled: true })] };
    expect(matches(person({ vehicles: [insured] }))).not.toContain('auto');
    expect(matches(person({ vehicles: [insured, lapsed] }))).toContain('auto');
    expect(matches(person({ vehicles: [{ policies: [] }] }))).toContain('auto');
  });

  it('por recuperar: a lapsed line not renewed nor replaced', () => {
    const expired = policy({ end_on: '2026-10-01' });
    expect(matches(person({ contracted: [expired] }))).toContain('recuperar');
    const renewed = policy({ end_on: '2026-10-01', renewal_policy_number: 'X2' });
    expect(matches(person({ contracted: [renewed] }))).not.toContain('recuperar');
    expect(matches(person({ contracted: [expired, policy()] }))).not.toContain('recuperar');
  });

  it('a policy line inferred from its car', () => {
    const expired = policy({ line: null, vehicle_id: 'v1', end_on: '2026-10-01' });
    expect(matches(person({ contracted: [expired] }))).toContain('recuperar');
  });

  it('need grows with each signal', () => {
    const plain = clientOpportunities(person(), [], TODAY).need;
    expect(plain).toEqual({ sin_gmm: 0, sin_vida: 0 });
    const needy = clientOpportunities(
      person({
        age: 58,
        medical_service: 'imss',
        income_range: 'mas_40',
        marital_status: 'casado',
      }),
      [relative({ relationship: 'hijo', economic_dependent: true })],
      TODAY,
    ).need;
    expect(needy.sin_gmm).toBe(4);
    expect(needy.sin_vida).toBe(3);
  });
});

describe('rankOpportunities', () => {
  const client = (id: string, need: IndexedClient['need']): IndexedClient => ({
    id,
    matches: new Set(Object.keys(need).filter(isOpportunity)),
    need,
  });
  const index = [
    client('a', { sin_gmm: 0, sin_vida: 0 }),
    client('b', { sin_gmm: 2 }),
    client('c', { sin_gmm: 1, sin_vida: 2 }),
  ];

  it('keeps clients with every picked opportunity, neediest first, list order on ties', () => {
    expect(rankOpportunities(index, ['sin_gmm'])).toEqual(['b', 'c', 'a']);
    expect(rankOpportunities(index, ['sin_gmm', 'sin_vida'])).toEqual(['c', 'a']);
  });

  it('lists only the opportunities someone has', () => {
    expect(availableOpportunities(index)).toEqual(['sin_gmm', 'sin_vida']);
  });
});
