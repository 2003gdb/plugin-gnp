import { describe, expect, it } from 'vitest';
import { read, type PolicyRead } from '@/lib/crm/document-extraction/types';
import { initialDraft, policyOnlyDraft, selectExisting, withPerson, withPolicy } from './draft';

// SAT's public sample RFC (Emma Gómez Díaz, born 1956-12-31); synthetic people only.
const policy = (rfc: string): PolicyRead => ({
  policy: { insurer: read('GNP', true), policy_number: read('00012345', true) },
  person: {
    first_names: read('Emma', false),
    last_name_1: read('Gómez', false),
    last_name_2: read('Díaz', false),
    rfc: read(rfc, true),
  },
  vehicle: {},
});

const saved = (extra: Record<string, string | null>) => ({
  person: {
    id: 'client',
    updated_at: 'now',
    first_names: 'Emma',
    last_name_1: 'Gómez',
    last_name_2: 'Díaz',
    rfc: null,
    birth_date: null,
    ...extra,
  },
  policies: [],
  vehicles: [],
});

describe('birth date from the policy RFC', () => {
  it('fills a new client from a policy alone', () => {
    const state = withPolicy(initialDraft(), policy('GODE561231GR8'));
    expect(state.draft.person['birth_date']).toBe('1956-12-31');
  });

  it('lets the INE win and skips an RFC whose check digit fails', () => {
    const withIne = withPerson(withPolicy(initialDraft(), policy('GODE561231GR8')), {
      birth_date: read('1956-12-30', true),
    });
    expect(withIne.draft.person['birth_date']).toBe('1956-12-30');
    const misread = withPolicy(initialDraft(), policy('GODE561231GR9'));
    expect(misread.draft.person['birth_date']).toBeUndefined();
  });

  it('completes the RFC and birth date of a saved client missing them', () => {
    const state = selectExisting(
      withPolicy(initialDraft(), policy('GODE561231GR8')),
      'client',
      saved({}),
    );
    expect(policyOnlyDraft(state).draft.person).toEqual({
      rfc: 'GODE561231GR8',
      birth_date: '1956-12-31',
    });
  });

  it('never overwrites a saved birth date and ignores a policy held by someone else', () => {
    const start = withPolicy(initialDraft(), policy('GODE561231GR8'));
    const dated = selectExisting(start, 'client', saved({ birth_date: '1956-01-01' }));
    expect(policyOnlyDraft(dated).draft.person).toEqual({ rfc: 'GODE561231GR8' });
    const child = selectExisting(
      start,
      'client',
      saved({ first_names: 'Luis', last_name_2: 'Ruiz' }),
    );
    expect(policyOnlyDraft(child).draft.person).toEqual({});
  });
});
