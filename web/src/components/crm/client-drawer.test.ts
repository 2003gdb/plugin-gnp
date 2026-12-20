import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { ClientDetail, ClientRow } from '@/lib/crm/client-types';
import type { PersonView } from '@/lib/crm/portfolio-types';
import { ClientDrawer } from './client-drawer';

vi.mock('server-only', () => ({}));

const BASE_SUMMARY: ClientRow = {
  id: '20000000-0000-4000-8000-000000000002',
  name: 'Manuel Alejandro Gonzalez Villegas',
  wa_id: null,
  phone: null,
  client_type: 'cliente',
  insurers: [],
  policy: null,
};

const BASE_PERSON: PersonView = {
  id: BASE_SUMMARY.id,
  agent_id: '20000000-0000-4000-8000-000000000001',
  name: BASE_SUMMARY.name,
  wa_id: null,
  phone: '+525512345678',
  phone_type: null,
  email: 'daniel@ejemplo.com',
  client_type: 'cliente',
  lines: [],
  insurers: [],
  rfc: null,
  curp: null,
  first_names: 'Manuel Alejandro',
  last_name_1: 'Gonzalez',
  last_name_2: 'Villegas',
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
  created_at: '2026-12-20T00:00:00Z',
  updated_at: '2026-12-20T00:00:00Z',
};

const noop = (): void => undefined;

describe('ClientDrawer header contact links', () => {
  it('links a valid phone to WhatsApp without underline and omits Agenda comercial', () => {
    const withPhone = renderToStaticMarkup(
      createElement(ClientDrawer, {
        summary: { ...BASE_SUMMARY, phone: '+525512345678' },
        detail: undefined,
        revision: 0,
        error: undefined,
        initialTab: 'datos',
        hasBotEngine: false,
        onClose: noop,
        onChange: noop,
        onReload: noop,
      }),
    );
    expect(withPhone).toContain('href="https://wa.me/525512345678"');
    expect(withPhone).toContain('+52 55 1234 5678');
    expect(withPhone).toContain('no-underline');
    expect(withPhone).not.toContain('Agenda comercial');

    const withoutPhone = renderToStaticMarkup(
      createElement(ClientDrawer, {
        summary: BASE_SUMMARY,
        detail: undefined,
        revision: 0,
        error: undefined,
        initialTab: 'datos',
        hasBotEngine: false,
        onClose: noop,
        onChange: noop,
        onReload: noop,
      }),
    );
    expect(withoutPhone).toContain('Sin teléfono');
    expect(withoutPhone).not.toContain('https://wa.me/');
    expect(withoutPhone).not.toContain('Agenda comercial');
  });

  it('links the email with mailto beside the WhatsApp phone link when present', () => {
    const detail: ClientDetail = {
      id: BASE_SUMMARY.id,
      updated_at: '2026-12-20T00:00:00Z',
      name: BASE_SUMMARY.name,
      wa_id: null,
      phone: '+525512345678',
      client_type: 'cliente',
      lines: [],
      links: { ids: [], message: null, mfa: false },
      canEditCommercial: true,
      portfolio: {
        person: BASE_PERSON,
        group: { main: null, members: [] },
        vehicles: [],
        policies: [],
        changes: [],
      },
    };
    const html = renderToStaticMarkup(
      createElement(ClientDrawer, {
        summary: { ...BASE_SUMMARY, phone: '+525512345678' },
        detail,
        revision: 0,
        error: undefined,
        initialTab: 'datos',
        hasBotEngine: false,
        onClose: noop,
        onChange: noop,
        onReload: noop,
      }),
    );
    expect(html).toContain('href="https://wa.me/525512345678"');
    expect(html).toContain('href="mailto:daniel@ejemplo.com"');
    expect(html).toContain('daniel@ejemplo.com');
  });
});
