import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { ClientDetail } from '@/lib/crm/client-types';
import type { PersonView } from '@/lib/crm/portfolio-types';
import { ClientSections } from './client-sections';
import { ContactEditing } from './contact-editing';
import { SaveStatusProvider } from './save-status';

vi.mock('server-only', () => ({}));

const BASE_PERSON: PersonView = {
  id: '20000000-0000-4000-8000-000000000002',
  agent_id: '20000000-0000-4000-8000-000000000001',
  name: 'Ana Perez Lopez',
  wa_id: null,
  phone: '+525512345678',
  phone_type: null,
  email: null,
  client_type: 'cliente',
  lines: [],
  insurers: [],
  rfc: null,
  curp: null,
  first_names: 'Ana',
  last_name_1: 'Perez',
  last_name_2: 'Lopez',
  person_type: 'fisica',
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
  created_at: '2026-12-12T18:00:00Z',
  updated_at: '2026-12-12T18:00:00Z',
};

function renderSections(personOverrides: Partial<PersonView> = {}): string {
  const person: PersonView = { ...BASE_PERSON, ...personOverrides };
  const detail: ClientDetail = {
    id: person.id,
    updated_at: person.updated_at,
    name: person.name,
    wa_id: person.wa_id,
    phone: person.phone,
    client_type: person.client_type,
    lines: [],
    links: { ids: [], message: null, mfa: false },
    canEditCommercial: true,
    portfolio: {
      person,
      group: { main: null, members: [] },
      vehicles: [],
      policies: [],
      changes: [],
    },
  };
  const sections = createElement(ClientSections, {
    detail,
    person,
    suggestions: { business: [], occupation: [] },
  });
  return renderToStaticMarkup(
    createElement(SaveStatusProvider, {
      children: createElement(ContactEditing, {
        detail,
        onChange: () => undefined,
        onReload: () => undefined,
        children: sections,
      }),
    }),
  );
}

describe('ClientSections layout', () => {
  it('places Edad side by side with Género in Datos personales and removes it from Perfil', () => {
    const html = renderSections();
    const datosIdx = html.indexOf('Datos personales');
    const genderIdx = html.indexOf('Género');
    const ageIdx = html.indexOf('Edad');
    const rfcIdx = html.indexOf('RFC');
    const perfilIdx = html.indexOf('>Perfil<');

    expect(datosIdx).toBeGreaterThan(-1);
    expect(genderIdx).toBeGreaterThan(datosIdx);
    expect(ageIdx).toBeGreaterThan(genderIdx);
    expect(rfcIdx).toBeGreaterThan(ageIdx);
    expect(html.indexOf('Edad', perfilIdx)).toBe(-1);
    expect(html).toContain('grid-cols-[auto_minmax(0,1fr)]');
  });

  it('shows computed age without the birth-date helper text and omits empty Género label for moral entities', () => {
    const withBirth = renderSections({ birth_date: '1990-05-15' });
    expect(withBirth).toContain('años');
    expect(withBirth).not.toContain('por fecha de nacimiento');

    const moral = renderSections({ person_type: 'moral' });
    expect(moral).toContain('Edad');
    expect(moral).not.toContain('>Género<');
  });
});
