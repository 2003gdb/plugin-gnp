import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { ClientDetail, ClientRow } from '@/lib/crm/clients-data';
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
    quoteStatus: null,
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
          state: null,
          street: null,
        },
        group: { main: null, members: [] },
        vehicles: [],
        policies: [],
        quotes: [],
        changes: [],
      },
    };
    expect(toRow(detail).phone).toBe('+525599001122');
  });
});

describe('ClientsTable phone & Cobranza-only policy rendering', () => {
  it('displays formatted contact phone when wa_id is null and Sin teléfono only when both are missing', () => {
    const html = renderToStaticMarkup(
      createElement(ClientsTable, {
        clients: [
          makeRow({ id: 'c1', name: 'Con Teléfono', wa_id: null, phone: '+525599001122' }),
          makeRow({ id: 'c2', name: 'Sin Ninguno', wa_id: null, phone: null }),
        ],
        hrefFor: (id) => `/clientes?cliente=${id}`,
        openId: null,
        onOpen: vi.fn(),
        onPrefetch: vi.fn(),
      }),
    );
    expect(html).toContain('+52 55 9900 1122');
    expect(html).toContain('Sin teléfono');
  });

  it('renders insurer and policy number without a fake expiration date when policy.end_on is null', () => {
    const html = renderToStaticMarkup(
      createElement(ClientsTable, {
        clients: [
          makeRow({
            id: 'c3',
            name: 'Cobranza GNP',
            policy: {
              insurer: 'GNP',
              end_on: null,
              number: '0000123456',
              payment: 'MENSUAL',
              more: 0,
              possibleCancellation: false,
            },
          }),
        ],
        hrefFor: (id) => `/clientes?cliente=${id}`,
        openId: null,
        onOpen: vi.fn(),
        onPrefetch: vi.fn(),
      }),
    );
    expect(html).toContain('GNP');
    expect(html).toContain('0000123456');
    expect(html).toContain('Mensual');
    expect(html).not.toContain('vence');
  });
});
