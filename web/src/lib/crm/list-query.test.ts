import { describe, expect, it } from 'vitest';
import { listHref, listPaths, parseListQuery, parseTab, searchPattern } from './list-query';

describe('parseListQuery', () => {
  it('keeps known values and drops the rest', () => {
    expect(
      parseListQuery({ tipo: 'cliente', aseguradora: ' Quálitas ', q: '  ana ' }),
    ).toEqual({ type: 'cliente', insurer: 'Quálitas', q: 'ana', attention: null });
    expect(parseListQuery({ tipo: 'vip', etapa: 'listo', aseguradora: '  ' })).toEqual({
      type: null,
      insurer: null,
      q: '',
      attention: null,
    });
  });
});

describe('listHref', () => {
  it('builds the URL with only what is set', () => {
    expect(listHref({ type: null, insurer: null, q: '', attention: null })).toBe(
      '/clientes',
    );
    expect(
      listHref(
        { type: 'cliente', insurer: 'GNP', q: 'ana', attention: null },
        { cliente: 'abc' },
      ),
    ).toBe('/clientes?tipo=cliente&aseguradora=GNP&q=ana&cliente=abc');
  });

  it('stays on the admin "ver como" page when given its path', () => {
    const { path } = listPaths('8b4ab96a-21d8-4ddf-a594-583d3b9a11a2');
    expect(
      listHref({ type: null, insurer: null, q: 'abc', attention: null }, { path }),
    ).toBe('/admin/ver/8b4ab96a-21d8-4ddf-a594-583d3b9a11a2/clientes?q=abc');
  });

  it('round-trips an insurer with an accent', () => {
    const href = listHref({ type: null, insurer: 'Quálitas', q: '', attention: null });
    const params = Object.fromEntries(new URLSearchParams(href.split('?')[1]));
    expect(parseListQuery(params).insurer).toBe('Quálitas');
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

describe('attention tab', () => {
  it('keeps a known reason in the URL and drops anything else', () => {
    expect(parseListQuery({ atender: 'pausa' }).attention).toBe('pausa');
    expect(parseListQuery({ atender: 'todas' }).attention).toBe('todas');
    expect(parseListQuery({ atender: 'otra' }).attention).toBeNull();
    expect(listHref({ ...parseListQuery({}), attention: 'te_busca' })).toBe(
      '/clientes?atender=te_busca',
    );
  });
});

describe('listPaths', () => {
  it('points the agent at their own list and an admin at the viewed agent', () => {
    expect(listPaths()).toEqual({
      base: '',
      path: '/clientes',
      api: '/api/clientes',
      cases: '/clientes/casos',
    });
    expect(listPaths('a1')).toEqual({
      base: '/admin/ver/a1',
      path: '/admin/ver/a1/clientes',
      api: '/api/admin/ver/a1/clientes',
      cases: '/admin/ver/a1/casos',
    });
  });
});

describe('estado filter', () => {
  it('parses valid portfolio states, drops invalid values, and round-trips through listHref', () => {
    expect(parseListQuery({ estado: 'por_renovar' }).estado).toBe('por_renovar');
    expect(parseListQuery({ estado: 'cancelada' }).estado).toBe('cancelada');
    expect(parseListQuery({ estado: 'bien' }).estado).toBe('bien');
    expect(parseListQuery({ estado: 'sin_datos' }).estado).toBe('sin_datos');
    expect(parseListQuery({ estado: 'antiguo_cliente' }).estado).toBeUndefined();
    const href = listHref({ ...parseListQuery({}), estado: 'por_renovar' });
    expect(href).toBe('/clientes?estado=por_renovar');
    const params = Object.fromEntries(new URLSearchParams(href.split('?')[1]));
    expect(parseListQuery(params).estado).toBe('por_renovar');
  });
});

describe('parseTab', () => {
  it('keeps a known tab and falls back to the summary', () => {
    expect(parseTab('cotizacion')).toBe('cotizacion');
    expect(parseTab('whatsapp')).toBe('whatsapp');
    expect(parseTab('otra')).toBe('datos');
    expect(parseTab(undefined)).toBe('datos');
  });
});
