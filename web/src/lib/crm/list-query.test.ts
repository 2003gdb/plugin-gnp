import { describe, expect, it } from 'vitest';
import { listHref, parseListQuery, searchPattern } from './list-query';

describe('parseListQuery', () => {
  it('keeps known values and drops the rest', () => {
    expect(parseListQuery({ tipo: 'cliente', etapa: 'listo', q: '  ana ' })).toEqual({
      type: 'cliente',
      stage: 'listo',
      q: 'ana',
    });
    expect(parseListQuery({ tipo: 'vip', etapa: ['x'] })).toEqual({
      type: null,
      stage: null,
      q: '',
    });
  });
});

describe('listHref', () => {
  it('builds the URL with only what is set', () => {
    expect(listHref({ type: null, stage: null, q: '' })).toBe('/clientes');
    expect(listHref({ type: 'cliente', stage: null, q: 'ana' }, 'abc')).toBe(
      '/clientes?tipo=cliente&q=ana&cliente=abc',
    );
  });
});

describe('searchPattern', () => {
  it('wraps the term and strips characters that would break the filter', () => {
    expect(searchPattern('ana')).toBe('%ana%');
    expect(searchPattern('a,b)(%_')).toBe('%a b%');
    expect(searchPattern('Méndez')).toBe('%mendez%');
    expect(searchPattern('ABC-123-D')).toBe('%abc123d%');
    expect(searchPattern('GAMC900101AB1')).toBe('%gamc900101ab1%');
    expect(searchPattern(' , ')).toBeNull();
  });
});
