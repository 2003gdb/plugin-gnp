import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { identityHints } from '@/lib/crm/identity-hints';
import type { PersonView } from '@/lib/crm/portfolio-types';
import { GenderButtons } from './gender-buttons';
import { GenderSelector } from './gender-selector';
import { pendingIdentityHints } from './client-sections';

vi.mock('server-only', () => ({}));

const noop = (): void => undefined;

describe('GenderButtons and GenderSelector', () => {
  it('shows an assumed gender filled like a saved one, and only the saved one with a checkmark', () => {
    const suggested = renderToStaticMarkup(
      createElement(GenderButtons, { value: null, hint: 'femenino', onChange: noop }),
    );
    expect(suggested).toContain('aria-label="Mujer (asumido). Guardar"');
    expect(suggested).toContain('bg-pink-500');
    expect(suggested).not.toContain('border-dashed');
    expect(suggested).toContain('aria-label="Cambiar a Hombre"');
    expect(suggested).toContain('aria-pressed="true"');

    const confirmed = renderToStaticMarkup(
      createElement(GenderButtons, { value: 'masculino', hint: 'femenino', onChange: noop }),
    );
    expect(confirmed).toContain('aria-label="Hombre. Quitar"');
    expect(confirmed).toContain('aria-pressed="true"');
    expect(confirmed).not.toContain('border-dashed');
  });

  it('keeps legacy non-standard values unselected without suggesting an overwrite', () => {
    const html = renderToStaticMarkup(
      createElement(GenderSelector, {
        value: 'otro',
        firstNames: 'Daniela',
        curp: 'GOMA900215MDFRRN04',
        onChange: noop,
      }),
    );
    expect(html).not.toContain('aria-pressed="true"');
    expect(html).not.toContain('border-dashed');
    expect(html).not.toContain('Sugerencia:');
  });

  it('disables both controls and suppresses suggestions when read-only', () => {
    const html = renderToStaticMarkup(
      createElement(GenderSelector, {
        value: null,
        firstNames: 'Daniela',
        disabled: true,
        onChange: noop,
      }),
    );
    expect(html).not.toContain('border-dashed');
    expect(html.match(/disabled=""/gu)).toHaveLength(2);
  });
});

describe('HintsBar regression', () => {
  it('excludes gender from CURP bulk completion so only the selector writes gender', () => {
    const person: PersonView = {
      id: 'c1',
      agent_id: 'a1',
      name: 'Ana Gómez',
      wa_id: null,
      phone: '+525512345678',
      phone_type: null,
      email: null,
      client_type: 'cliente',
      lines: [],
      insurers: [],
      rfc: null,
      curp: 'GOMA900215MDFRRN04',
      first_names: 'Ana',
      last_name_1: 'Gómez',
      last_name_2: null,
      person_type: null,
      birth_date: null,
      gender: null,
      nationality: null,
      birth_country: null,
      address_type: null,
      street: null,
      ext_number: null,
      int_number: null,
      colony: null,
      postal_code: null,
      municipality: null,
      state: null,
      country: null,
      business_name: null,
      incorporation_date: null,
      mercantile_folio: null,
      pep: null,
      pep_agency: null,
      pep_role: null,
      fiscal_regime: null,
      fiscal_name: null,
      fiscal_address_same: null,
      fiscal_address: null,
      group_main_id: null,
      relationship: null,
      age: null,
      drives: null,
      other_insurance: null,
      other_insurer: null,
      direct_contact: true,
      business: null,
      occupation: null,
      notes: null,
      income_range: null,
      conditions: null,
      conditions_status: null,
      medical_service: null,
      medical_service_other: null,
      retirement: null,
      retirement_other: null,
      economic_dependent: null,
      marital_status: null,
      data: {},
      extra: {},
      search_text: null,
      completeness: 0,
      created_at: '2026-12-18T00:00:00Z',
      updated_at: '2026-12-18T00:00:00Z',
    };
    const hints = identityHints(person, '2026-12-18');
    expect(hints.gender).toBe('femenino');
    const fields = pendingIdentityHints(person, hints).map(([field]) => field);
    expect(fields).toContain('birth_date');
    expect(fields).not.toContain('gender');
  });
});
