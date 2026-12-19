import { describe, expect, it } from 'vitest';
import { findMexicanStateMention, normalizeMexicanState, stateFromPostalCode } from './mexico-states';

describe('mexico-states', () => {
  it('maps SEPOMEX 2-digit postal code prefixes to Mexican states', () => {
    expect(stateFromPostalCode('06700')).toBe('Ciudad de México');
    expect(stateFromPostalCode('55190')).toBe('Estado de México');
    expect(stateFromPostalCode('76000')).toBe('Querétaro');
    expect(stateFromPostalCode('123')).toBeUndefined();
  });

  it('normalizes printed state names, abbreviations and ambiguous Mexico with postal code', () => {
    expect(normalizeMexicanState('DISTRITO FEDERAL')).toBe('Ciudad de México');
    expect(normalizeMexicanState('EDO MEX')).toBe('Estado de México');
    expect(normalizeMexicanState('Mexico', '55190')).toBe('Estado de México');
    expect(normalizeMexicanState('Mexico', '06700')).toBe('Ciudad de México');
  });

  it('finds issuing state mentions in document headers', () => {
    expect(findMexicanStateMention('GOBIERNO DE LA CIUDAD DE MEXICO\nSEMOVI')).toBe(
      'Ciudad de México',
    );
    expect(findMexicanStateMention('SECRETARIA DE MOVILIDAD DEL ESTADO DE MEXICO')).toBe(
      'Estado de México',
    );
  });
});
