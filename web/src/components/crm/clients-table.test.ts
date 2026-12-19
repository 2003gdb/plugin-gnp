import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { ClientDetail, ClientRow } from '@/lib/crm/client-types';
import { ClientsTable } from './clients-table';
import { CONTACT_A, testContact } from './test-contact';

vi.mock('server-only', () => ({}));
const { toRow } = await import('./clients-view');

function makeRow(overrides: Partial<ClientRow> = {}): ClientRow {
  return {
    id: CONTACT_A,
    name: 'Sofía Mendoza',
    wa_id: null,
    phone: null,
    client_type: 'cliente',
    insurers: ['GNP'],
    policy: null,
    portfolioState: 'sin_datos',
    urgencyDays: null,
    urgencyReason: null,
    ...overrides,
  };
}

describe('toRow', () => {
  it('preserves saved contact phone when wa_id is null and portfolio is absent', () => {
    const detail: ClientDetail = {
      ...testContact(),
      wa_id: null,
      phone: '+525599001122',
      portfolio: null,
    };
    const row = toRow(detail);
    expect(row.wa_id).toBeNull();
    expect(row.phone).toBe('+525599001122');
  });

  it('uses portfolio.person.phone as the authoritative phone when portfolio is loaded', () => {
    const base = testContact();
    const detail: ClientDetail = {
      ...base,
      wa_id: null,
      phone: '+525500000000',
      portfolio: {
        person: {
          id: base.id,
          agent_id: 'agent-1',
          name: base.name,
          wa_id: null,
          phone: '+525599001122',
          phone_type: null,
          client_type: 'cliente',
          direct_contact: true,
          created_at: base.updated_at,
          updated_at: base.updated_at,
          insurers: ['GNP'],
          lines: ['autos'],
          data: {},
          extra: {},
          address_type: null,
          age: null,
          birth_country: null,
          birth_date: null,
          business: null,
          business_name: null,
          colony: null,
          country: null,
          curp: null,
          drives: null,
          email: null,
          ext_number: null,
          first_names: null,
          fiscal_address: null,
          fiscal_address_same: null,
          fiscal_name: null,
          fiscal_regime: null,
          gender: null,
          group_main_id: null,
          incorporation_date: null,
          int_number: null,
          last_name_1: null,
          last_name_2: null,
          mercantile_folio: null,
          municipality: null,
          nationality: null,
          notes: null,
          occupation: null,
          other_insurance: null,
          other_insurer: null,
          pep: null,
          pep_agency: null,
          pep_role: null,
          person_type: null,
          postal_code: null,
          relationship: null,
          rfc: null,
          search_text: null,
          completeness: 0,
          state: null,
          street: null,
          income_range: null,
          marital_status: null,
          conditions: null,
          conditions_status: null,
          medical_service: null,
          medical_service_other: null,
          retirement: null,
          retirement_other: null,
          economic_dependent: null,
        },
        group: { main: null, members: [] },
        vehicles: [],
        policies: [],
        changes: [],
      },
    };
    expect(toRow(detail).phone).toBe('+525599001122');
  });
});

describe('ClientsTable phone & Cobranza-only policy rendering', () => {
  it('hides the phone subtitle under a client name and falls back to phone only when unnamed', () => {
    const html = renderToStaticMarkup(
      createElement(ClientsTable, {
        clients: [
          makeRow({ id: 'c1', name: 'Con Teléfono', wa_id: null, phone: '+525599001122' }),
          makeRow({ id: 'c2', name: 'Sin Ninguno', wa_id: null, phone: null }),
          makeRow({ id: 'c3', name: '', wa_id: null, phone: '+525511223344' }),
        ],
        hrefFor: (id) => `/clientes?cliente=${id}`,
        openId: null,
        onOpen: vi.fn(),
        onPrefetch: vi.fn(),
      }),
    );
    expect(html).not.toContain('+52 55 9900 1122');
    expect(html).not.toContain('Sin teléfono');
    expect(html).toContain('+52 55 1122 3344');
  });

  it('shows age, insurers and ramos, without estado, quote or policy columns', () => {
    const html = renderToStaticMarkup(
      createElement(ClientsTable, {
        clients: [
          makeRow({
            age: 38,
            dependents: 3,
            income_range: '20_40',
            insurers: ['GNP', 'Quálitas'],
            lines: ['autos', 'gastos_medicos'],
          }),
        ],
        hrefFor: (id) => `/clientes?cliente=${id}`,
        openId: null,
        onOpen: vi.fn(),
        onPrefetch: vi.fn(),
      }),
    );
    expect(html).toContain('38');
    expect(html).toContain('>3<');
    expect(html).toContain('$20,000 a $40,000');
    expect(html).toContain('Quálitas');
    expect(html).toContain('Gastos médicos');
    for (const gone of ['Estado', 'Cotización', 'Póliza', 'Copiar póliza']) {
      expect(html).not.toContain(gone);
    }
  });
});
