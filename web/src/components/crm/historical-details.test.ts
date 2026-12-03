import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { HistoricalDetails, hasHistory } from './historical-details';
import { testContact } from './test-contact';
describe('CRM-01 · historical fields are evidence, not canonical subject assignments', () => {
  it('preserves literal CP and ambiguous model, labels origins and never offers legacy fact edits', () => {
    const html = renderToStaticMarkup(createElement(HistoricalDetails, { detail: testContact() }));
    for (const value of [
      '01900',
      'Texto ambiguo',
      'Nombre anterior',
      'RFC-ANTERIOR',
      'SERIE-ANTERIOR',
      'HISTORICAL-TEST',
      'Literal antiguo no confirmado',
    ])
      expect(html).toContain(value);
    expect(html).toContain('solo lectura');
    expect(html).toContain('Origen: portal anterior');
    expect(html).not.toContain('Agenda sintética');
    expect(html).not.toContain('<input');
    expect(html).not.toContain('<form');
  });
  it('an empty old value stays empty and is not turned into UNKNOWN or a canonical absence', () => {
    const html = renderToStaticMarkup(
      createElement(HistoricalDetails, {
        detail: { ...testContact(), data: { codigo_postal: '' } },
      }),
    );
    expect(html).toContain('Dato anterior: codigo_postal');
    expect(html).not.toContain('UNKNOWN');
    expect(html).not.toContain('Desconocido');
  });
  it('says when the old portal left nothing, so the card can skip it', () => {
    expect(hasHistory(testContact())).toBe(true);
    const empty = {
      ...testContact(),
      data: { _import: { batch: 'x' } },
      policy_number: null,
      policy_start_on: null,
      coverage: null,
      rfc: null,
      vin: null,
      plates: null,
    };
    expect(hasHistory(empty)).toBe(false);
  });
});
