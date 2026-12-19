import { describe, expect, it } from 'vitest';
import { genderSources, resolveGender } from './resolve';
import { meetsThreshold, normalizeGivenName } from './rules';

// Synthetic CURPs with valid check digits; these are not contact records.
const female = 'GOMA900215MDFRRN04';
const unspecified = 'GOMA900215XDFRRN08';

describe('gender suggestions', () => {
  it('prefers a checked CURP or a consistent INE reading over names', () => {
    expect(resolveGender({ curp: female, firstNames: 'Juan' })).toEqual({
      kind: 'suggestion',
      gender: 'femenino',
      source: 'document',
    });
    expect(
      resolveGender({ ineGender: { value: 'masculino', status: 'leido' }, firstNames: 'Daniela' }),
    ).toEqual({
      kind: 'suggestion',
      gender: 'masculino',
      source: 'document',
    });
  });

  it('blocks weaker suggestions for missing certainty, disagreement or an explicit X', () => {
    for (const doc of [
      { curp: unspecified },
      { curp: female.slice(0, 17) + '9' },
      { ineGender: { value: 'X', status: 'revisar' as const } },
      { ineGender: { value: 'femenino', status: 'revisar' as const } },
      { curp: female, ineGender: { value: 'masculino', status: 'leido' as const } },
    ])
      expect(resolveGender({ ...doc, firstNames: 'Daniela' })).toEqual({ kind: 'pending' });
  });

  it('uses the complete catalogue, including ambiguous names and minority counts', () => {
    expect(resolveGender({ firstNames: 'Mari\u0301a' })).toEqual({
      kind: 'suggestion',
      gender: 'femenino',
      source: 'cdmx',
    });
    expect(resolveGender({ firstNames: 'Juan' })).toEqual({
      kind: 'suggestion',
      gender: 'masculino',
      source: 'cdmx',
    });
    expect(resolveGender({ firstNames: 'Cruz' })).toEqual({ kind: 'pending' });
    expect(resolveGender({ firstNames: 'Guadalupe' })).toEqual({ kind: 'pending' });
    // The source undercounts José (it splits "María José"); alone it is a man's name.
    expect(resolveGender({ firstNames: 'José' })).toEqual({
      kind: 'suggestion',
      gender: 'masculino',
      source: 'cdmx',
    });
  });

  it('gives a compound name the gender of its first name, as in José María and María José', () => {
    const expected: [string, 'femenino' | 'masculino'][] = [
      ['José Luis', 'masculino'],
      ['José María', 'masculino'],
      ['José de Jesús', 'masculino'],
      ['María José', 'femenino'],
      ['María de Jesús', 'femenino'],
      ['Ma del Carmen Pilar', 'femenino'],
      ['Guadalupe Fabiola', 'femenino'],
      ['Karla Sinteticanombre', 'femenino'],
    ];
    for (const [firstNames, gender] of expected)
      expect(resolveGender({ firstNames })).toEqual({ kind: 'suggestion', gender, source: 'cdmx' });
  });

  it('suggests for compound names only when every name agrees and abstains on conflicts or ambiguity', () => {
    expect(resolveGender({ firstNames: 'Karla Fabiola' })).toEqual({
      kind: 'suggestion',
      gender: 'femenino',
      source: 'cdmx',
    });
    expect(resolveGender({ firstNames: 'Miguel Ángel' })).toEqual({
      kind: 'suggestion',
      gender: 'masculino',
      source: 'cdmx',
    });
    expect(resolveGender({ firstNames: 'María de Lourdes' })).toEqual({
      kind: 'suggestion',
      gender: 'femenino',
      source: 'cdmx',
    });
    expect(resolveGender({ firstNames: 'María de los Ángeles' })).toEqual({
      kind: 'suggestion',
      gender: 'femenino',
      source: 'cdmx',
    });
    for (const ambiguous of [
      'Gary Yoselin',
      'Guadalupe Cruz',
      'Guadalupe Sinteticanombre',
      'de Ana',
      'Ana M.',
    ])
      expect(resolveGender({ firstNames: ambiguous })).toEqual({ kind: 'pending' });
    expect(
      resolveGender({ firstNames: 'Karla Fabiola' }, { ...genderSources, cdmx: false }),
    ).toEqual({ kind: 'pending' });
  });

  it('only escalates an unknown single given name and respects independent source switches', () => {
    const input = { firstNames: 'Sinteticanombre' };
    expect(resolveGender(input)).toEqual({ kind: 'remote', name: 'SINTETICANOMBRE' });
    expect(resolveGender(input, { ...genderSources, genderize: false })).toEqual({
      kind: 'pending',
    });
    expect(resolveGender({ firstNames: 'Daniela' }, { ...genderSources, cdmx: false })).toEqual({
      kind: 'remote',
      name: 'DANIELA',
    });
    expect(resolveGender({ curp: female }, { ...genderSources, document: false })).toEqual({
      kind: 'pending',
    });
  });

  it('skips companies and any stored value, including a legacy value', () => {
    for (const metadata of [
      { personType: 'moral' },
      { storedGender: 'masculino' },
      { storedGender: 'otro' },
    ])
      expect(resolveGender({ curp: female, ...metadata })).toEqual({ kind: 'pending' });
  });

  it('rejects multiple names, initials, identifiers and oversized inputs', () => {
    for (const input of ['José María', 'X', '123', 'ANA@EXAMPLE.COM', female, 'A'.repeat(41)])
      expect(normalizeGivenName(input)).toBeNull();
    expect(normalizeGivenName('  Lucía  ')).toBe('LUCÍA');
  });

  it('requires both sufficient observations and a valid probability', () => {
    expect(meetsThreshold(0.95, 100)).toBe(true);
    for (const [probability, count] of [
      [0.94, 100],
      [1, 99],
      [2, 100],
      [NaN, 500],
      [1, 100.5],
    ] as const)
      expect(meetsThreshold(probability, count)).toBe(false);
  });
});
