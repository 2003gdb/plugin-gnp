import { describe, expect, it } from 'vitest';
import { read } from '@/lib/crm/document-extraction/types';
import { agrees, crossCheck } from './cross-check';
import { initialDraft, withDocument, withPerson } from './draft';

// Synthetic people only.
describe('crossCheck', () => {
  it('confirms a doubtful value another document agrees with', () => {
    const value = crossCheck('last_name_1', [read('Pérez', false), read('PEREZ', false)]);
    expect(value).toEqual(read('Pérez', true));
  });

  it('sends a sure value to review when another sure document disagrees', () => {
    expect(crossCheck('plates', [read('TAR999', true), read('POL123', true)])).toEqual(
      read('TAR999', false),
    );
  });

  it('ignores a doubtful disagreeing reading', () => {
    expect(crossCheck('plates', [read('TAR999', true), read('T4R', false)])).toEqual(
      read('TAR999', true),
    );
  });

  it('keeps a lone value as it was read', () => {
    expect(crossCheck('vin', [read('X', false)])).toEqual(read('X', false));
    expect(crossCheck('vin', [])).toBeUndefined();
  });

  it('matches an RFC to its 10-character start and keeps the full one', () => {
    expect(agrees('rfc', 'PELA900115', 'pela-900115-ab1')).toBe(true);
    expect(agrees('rfc', 'PELA9001', 'PELA900115AB1')).toBe(false);
    expect(agrees('street', 'Calle', 'Calle Uno')).toBe(false);
    expect(crossCheck('rfc', [read('PELA900115', false), read('PELA900115AB1', true)])).toEqual(
      read('PELA900115AB1', true),
    );
  });
});

describe('draft with several documents', () => {
  it('confirms the INE name with the policy and shows no alternatives for one RFC', () => {
    let state = withPerson(initialDraft(), {
      last_name_1: read('Pérez', false),
      rfc: read('PELA900115', false),
    });
    state = withDocument(state, 'poliza', {
      person: { last_name_1: read('PEREZ', true), rfc: read('PELA900115AB1', true) },
    });
    expect(state.draft.person['rfc']).toBe('PELA900115AB1');
    expect(state.review.has('person.last_name_1')).toBe(false);
    expect(state.review.has('person.rfc')).toBe(false);
    expect(state.alternatives['person.rfc']).toBeUndefined();
  });

  it('marks the preferred value for review when documents disagree', () => {
    let state = withPerson(initialDraft(), { street: read('Calle INE', true) });
    state = withDocument(state, 'domicilio', { person: { street: read('Av. Comprobante', true) } });
    expect(state.draft.person['street']).toBe('Av. Comprobante');
    expect(state.review.has('person.street')).toBe(true);
  });
});
