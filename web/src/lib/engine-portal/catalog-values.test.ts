import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { fieldCaptureFieldSchema } from '@insurance-agent-platform/contracts';
import { CaseValueInput } from '@/components/crm/case-value-input';
import { catalogInput, currentList, formCatalogValue } from './catalog-values';

const shared = fieldCaptureFieldSchema.parse({
  field: 'necesidades.adicionales',
  subject: 'request',
  prompt: 'Coberturas adicionales',
  type: {
    kind: 'multi_enum',
    values: ['autopartes', 'inundacion', 'sin_extras', 'auto_prestado', 'sin_otros_autos'],
    exclusiveValues: [],
    scopes: [
      {
        question: 'Q36',
        prompt: 'Preocupaciones',
        codes: [
          { value: 'autopartes', classCode: 'autopartes', terms: ['autopartes'] },
          { value: 'inundacion', classCode: 'inundacion', terms: ['inundación'] },
        ],
        negative: { value: 'sin_extras', classCode: 'sin_extras' },
      },
      {
        question: 'Q39',
        prompt: 'Autos prestados',
        codes: [{ value: 'auto_prestado', classCode: 'prestado', terms: ['prestado'] }],
        negative: { value: 'sin_otros_autos', classCode: 'no' },
      },
    ],
  },
});
function scalar(kind: 'enum' | 'boolean' | 'year') {
  return fieldCaptureFieldSchema.parse({
    field: 'vehiculos.origen',
    subject: 'request',
    prompt: 'Dato de prueba',
    type: kind === 'enum' ? { kind, values: ['nacional', 'importado'] } : { kind },
  });
}
function form(codes: readonly string[]): FormData {
  const data = new FormData();
  for (const code of codes) data.append('codes', code);
  return data;
}

describe('CRM-01 · typed values come from the authenticated field catalog', () => {
  it('serializes a scoped checkbox list as canonical JSON while retaining the other group', () => {
    const normalized = { kind: 'text', text: '["autopartes","auto_prestado"]' };
    expect(currentList(shared, normalized)).toEqual({
      ok: true,
      value: ['autopartes', 'auto_prestado'],
    });
    expect(formCatalogValue(shared, form(['auto_prestado', 'inundacion']))).toEqual({
      ok: true,
      value: '["inundacion","auto_prestado"]',
    });
    const html = renderToStaticMarkup(
      createElement(CaseValueInput, {
        metadata: shared,
        current: normalized,
        disabled: false,
      }),
    );
    expect(html).toContain('Preocupaciones');
    expect(html).toContain('Autos prestados');
    expect((html.match(/checked=""/gu) ?? []).length).toBe(2);
    expect(html).toContain('name="codes"');
    expect(html).not.toContain('name="value"');
  });

  it('a negative is exclusive only within its own scope', () => {
    expect(formCatalogValue(shared, form(['autopartes', 'sin_extras']))).toEqual({
      ok: false,
      error: 'invalid_data',
    });
    expect(formCatalogValue(shared, form(['sin_extras', 'auto_prestado']))).toEqual({
      ok: true,
      value: '["sin_extras","auto_prestado"]',
    });
  });

  it.each([
    '[]',
    '["inventado"]',
    '["autopartes","autopartes"]',
    'autopartes,inundacion',
    'UNKNOWN',
    'NONE',
  ])('does not invent absence or accept a noncanonical list: %s', (input) => {
    expect(catalogInput(shared, input)).toEqual({ ok: false, error: 'invalid_data' });
  });

  it('preserves global exclusivity for an ordinary list and refuses a legacy sentence as current codes', () => {
    const usage = fieldCaptureFieldSchema.parse({
      field: 'perfil_uso.uso',
      subject: 'request',
      prompt: 'Uso',
      type: { kind: 'multi_enum', values: ['particular', 'vago'], exclusiveValues: ['vago'] },
    });
    expect(catalogInput(usage, '["particular","vago"]')).toEqual({
      ok: false,
      error: 'invalid_data',
    });
    expect(currentList(shared, { kind: 'text', text: 'Lo que me recomienden' })).toEqual({
      ok: false,
      error: 'invalid_data',
    });
    expect(currentList(shared, null)).toEqual({ ok: true, value: [] });
  });

  it('uses selects for enumerated and boolean metadata, keeping false distinct from missing', () => {
    const boolean = scalar('boolean');
    expect(catalogInput(boolean, 'false')).toEqual({ ok: true, value: 'false' });
    expect(catalogInput(boolean, '')).toEqual({ ok: false, error: 'invalid_data' });
    const html = renderToStaticMarkup(
      createElement(CaseValueInput, {
        metadata: boolean,
        current: { kind: 'text', text: 'false' },
        disabled: false,
      }),
    );
    expect(html).toContain('<select');
    expect(html).toMatch(/<option value="false" selected="">No/);
    expect(catalogInput(scalar('enum'), 'inventado')).toEqual({ ok: false, error: 'invalid_data' });
    expect(catalogInput(scalar('year'), '26')).toEqual({ ok: false, error: 'invalid_data' });
  });

  it('a human legacy field outside the catalog remains explicit nonempty text', () => {
    expect(catalogInput(undefined, 'Dato declarado')).toEqual({
      ok: true,
      value: 'Dato declarado',
    });
    expect(catalogInput(undefined, '')).toEqual({ ok: false, error: 'invalid_data' });
    const html = renderToStaticMarkup(
      createElement(CaseValueInput, {
        metadata: undefined,
        current: { kind: 'text', text: 'Dato anterior' },
        disabled: false,
      }),
    );
    expect(html).toContain('name="value"');
    expect(html).toContain('value="Dato anterior"');
  });
});
