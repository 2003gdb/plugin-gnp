import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { ClientDocumentView, Portfolio } from '@/lib/crm/portfolio-types';
import { AttachedDocuments } from './attached-documents';
import { ClientDocumentsPanel, formatLinkedDocumentTarget } from './client-documents';

vi.mock('server-only', () => ({}));

const AGENT = '20000000-0000-4000-8000-000000000001';
const DOC_1: ClientDocumentView = {
  id: '20000000-0000-4000-8000-000000000011',
  contact_id: '20000000-0000-4000-8000-000000000002',
  vehicle_id: '20000000-0000-4000-8000-000000000003',
  policy_id: null,
  kind: 'tarjeta',
  file_name: 'tarjeta-mazda.jpg',
  mime_type: 'image/jpeg',
  size_bytes: 204_800,
  created_at: '2026-12-12T18:00:00Z',
};
const DOC_2: ClientDocumentView = {
  id: '20000000-0000-4000-8000-000000000012',
  contact_id: '20000000-0000-4000-8000-000000000002',
  vehicle_id: null,
  policy_id: '20000000-0000-4000-8000-000000000004',
  kind: 'poliza',
  file_name: 'poliza-gnp.pdf',
  mime_type: 'application/pdf',
  size_bytes: 1_572_864,
  created_at: '2026-12-12T19:00:00Z',
};

const EMPTY_PERSON: Portfolio['person'] = {
  id: DOC_1.contact_id,
  agent_id: AGENT,
  name: 'Ana QA',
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
  last_name_1: 'QA',
  last_name_2: null,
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

function makePortfolio(documents: readonly ClientDocumentView[]): Portfolio {
  return {
    person: EMPTY_PERSON,
    group: { main: null, members: [] },
    vehicles: [
      {
        id: DOC_1.vehicle_id ?? 'v1',
        agent_id: AGENT,
        contact_id: DOC_1.contact_id,
        vin: null,
        plates: 'QA1234',
        engine_number: null,
        brand: 'Mazda',
        sub_brand: null,
        version: 'i Grand Touring',
        description: 'Mazda 3',
        model_year: 2024,
        vehicle_type: null,
        origin: 'residentes',
        use: null,
        circulation_state: null,
        verification_due_on: null,
        gnp_catalog_key: null,
        insured: false,
        extra: {},
        source: null,
        created_at: '2026-12-12T18:00:00Z',
        updated_at: '2026-12-12T18:00:00Z',
      },
    ],
    policies: [
      {
        id: DOC_2.policy_id ?? 'p1',
        agent_id: AGENT,
        vehicle_id: null,
        line: 'autos',
        insurer: 'GNP',
        policy_number: 'POL-99',
        previous_policy_number: null,
        renewal_policy_number: null,
        issued_on: null,
        start_on: null,
        end_on: null,
        new_or_renewal: null,
        business_name: null,
        product: null,
        package: null,
        indemnity_type: null,
        payment_channel: null,
        payment_frequency: null,
        payments_count: null,
        net_premium: null,
        policy_fee: null,
        installment_surcharge: null,
        tax: null,
        total_premium: null,
        commission: null,
        commission_paid: null,
        payment_status: null,
        payment_date: null,
        receipts: [],
        coverages: [],
        discounts: [],
        special_authorization: null,
        beneficiary_clause: null,
        cancelled: false,
        cancel_ot: null,
        cancel_date: null,
        cancel_cause: null,
        observations: null,
        agent_info: {},
        extra: {},
        review_notes: [],
        source: null,
        created_at: '2026-12-12T18:00:00Z',
        updated_at: '2026-12-12T18:00:00Z',
        people: [],
      },
    ],
    changes: [],
    documents,
  };
}

describe('ClientDocumentsPanel and AttachedDocuments', () => {
  it('renders an informative empty state and upload button when no documents exist', () => {
    const html = renderToStaticMarkup(
      createElement(ClientDocumentsPanel, {
        portfolio: makePortfolio([]),
        onDone: () => undefined,
      }),
    );
    expect(html).toContain('Sin documentos guardados.');
    expect(html).toContain('Subir documentos');
  });

  it('lists saved originals with linked car/policy labels and Abrir/Descargar links', () => {
    const portfolio = makePortfolio([DOC_1, DOC_2]);
    expect(formatLinkedDocumentTarget(DOC_1, portfolio)).toContain('Mazda');
    expect(formatLinkedDocumentTarget(DOC_2, portfolio)).toBe('GNP POL-99');

    const html = renderToStaticMarkup(
      createElement(ClientDocumentsPanel, {
        portfolio,
        agentId: AGENT,
        onDone: () => undefined,
      }),
    );
    expect(html).toContain('tarjeta-mazda.jpg');
    expect(html).toContain('Tarjeta de circulación');
    expect(html).toContain('poliza-gnp.pdf');
    expect(html).toContain('GNP POL-99');
    expect(html).toContain(`/api/clientes/documentos/${DOC_1.id}?agentId=${AGENT}`);
    expect(html).toContain(`/api/clientes/documentos/${DOC_2.id}?download=1&amp;agentId=${AGENT}`);
    expect(html).toContain('Abrir');
    expect(html).toContain('Descargar');
  });

  it('renders compact attached documents inline and returns empty when none are attached', () => {
    expect(renderToStaticMarkup(createElement(AttachedDocuments, { documents: [] }))).toBe('');
    const html = renderToStaticMarkup(createElement(AttachedDocuments, { documents: [DOC_2] }));
    expect(html).toContain('Archivos originales');
    expect(html).toContain('poliza-gnp.pdf');
    expect(html).toContain('1.5 MB');
  });
});
