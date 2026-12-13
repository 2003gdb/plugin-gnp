import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { read } from '@/lib/crm/document-extraction/types';
import { MAX_POLICIES } from '@/lib/crm/new-client';
import {
  addPolicy,
  edit,
  initialDraft,
  lookupQuery,
  withDocument,
  withPerson,
  withPolicy,
} from './draft';
import { ReviewStep, type ReviewProps } from './review-step';

// The card's editing context imports server actions; in the browser they are only references.
vi.mock('server-only', () => ({}));

// Synthetic people only.
const person = { group: 'person' } as const;

describe('new client draft', () => {
  it('fills read values and marks doubtful ones', () => {
    const state = withPerson(initialDraft(), {
      first_names: read('Ana Luisa', true),
      rfc: read('PELA900115', false),
    });
    expect(state.draft.person).toEqual({ first_names: 'Ana Luisa', rfc: 'PELA900115' });
    expect([...state.review]).toEqual(['person.rfc']);
  });

  it('never overwrites what the agent typed, and typing clears the mark', () => {
    let state = withPerson(initialDraft(), { rfc: read('PELA900115', false) });
    state = edit(state, { target: person, field: 'rfc' }, 'PELA900115AB1');
    expect(state.review.size).toBe(0);
    state = withPerson(state, { rfc: read('XXXX000000', true) });
    expect(state.draft.person['rfc']).toBe('PELA900115AB1');
  });

  it('puts the policy and its car in the first policy', () => {
    const state = withPolicy(initialDraft(), {
      policy: { line: read('autos', true), insurer: read('Quálitas', true) },
      vehicle: { vin: read('1M8GDM9AXKP042788', true) },
    });
    expect(state.draft.policies[0]).toEqual({
      fields: { line: 'autos', insurer: 'Quálitas' },
      vehicle: { vin: '1M8GDM9AXKP042788' },
    });
  });

  it('allows up to the maximum number of policies', () => {
    let state = initialDraft();
    for (let i = 0; i < MAX_POLICIES + 2; i++) state = addPolicy(state);
    expect(state.draft.policies).toHaveLength(MAX_POLICIES);
  });

  it('builds the lookup from the name parts, CURP, phone and policy numbers', () => {
    const state = withPerson(initialDraft(), {
      first_names: read('Ana', true),
      last_name_1: read('Pérez', true),
    });
    expect(lookupQuery(state.draft)).toMatchObject({
      fullName: 'Ana Pérez',
      curp: '',
      policyNumbers: [''],
    });
  });
});

function props(overrides: Partial<ReviewProps> = {}): ReviewProps {
  const noop = (): void => undefined;
  return {
    state: initialDraft(),
    matches: [],
    existing: undefined,
    error: undefined,
    saving: false,
    onEdit: noop,
    onPhone: noop,
    onAddPolicy: noop,
    onExisting: noop,
    onConfirm: noop,
    ...overrides,
  };
}

describe('review step', () => {
  it('shows the card sections, a required phone with +52 and Confirmar', () => {
    const html = renderToStaticMarkup(createElement(ReviewStep, props()));
    for (const text of ['Persona', 'Contacto', 'Domicilio', 'Datos de la póliza', 'Vigencia', 'Confirmar', 'Teléfono'])
      expect(html).toContain(text);
    expect(html).toContain('value="52"');
    expect(html).toMatch(/type="tel"[^>]*required/u);
    expect(html).not.toContain('Carro');
  });

  it('marks doubtful values and shows the car only for an auto policy', () => {
    const state = withPolicy(
      withPerson(initialDraft(), { curp: read('PELA900115MDFRPN09', false) }),
      { policy: { line: read('autos', true) }, vehicle: {} },
    );
    const html = renderToStaticMarkup(createElement(ReviewStep, props({ state })));
    expect(html).toContain('Revisa');
    expect(html).toContain('Carro');
  });

  it('offers to complete a client who already exists', () => {
    const match = {
      id: '00000000-0000-4000-8000-000000000001',
      name: 'Ana Pérez',
      reason: 'Misma CURP',
    };
    const html = renderToStaticMarkup(createElement(ReviewStep, props({ matches: [match] })));
    expect(html).toContain('Completar a Ana Pérez');
    const chosen = renderToStaticMarkup(
      createElement(ReviewStep, props({ matches: [match], existing: match })),
    );
    expect(chosen).toContain('Se guardará en la ficha de');
    expect(chosen).not.toMatch(/type="tel"[^>]*required/u);
  });

  it('prefers address proof over INE and vehicle document over policy while showing alternatives', () => {
    let state = withPerson(initialDraft(), { street: read('Calle INE', true) });
    state = withDocument(state, 'domicilio', { person: { street: read('Av. Comprobante', true) } });
    expect(state.draft.person['street']).toBe('Av. Comprobante');
    expect(state.alternatives['person.street']).toEqual([
      { source: 'Comprobante', value: 'Av. Comprobante' },
      { source: 'INE', value: 'Calle INE' },
    ]);

    state = withPolicy(state, {
      policy: { line: read('autos', true), insurer: read('GNP', true) },
      vehicle: { plates: read('POL123', true) },
    });
    state = withDocument(state, 'tarjeta', {
      vehicle: { plates: read('TAR999', true), version: read('Advance CVT', true) },
    });
    expect(state.draft.policies[0]?.vehicle['plates']).toBe('TAR999');
    expect(state.draft.policies[0]?.vehicle['version']).toBe('Advance CVT');
    expect(state.alternatives['vehicle.0.plates']).toEqual([
      { source: 'Tarjeta de circulación', value: 'TAR999' },
      { source: 'Póliza', value: 'POL123' },
    ]);
  });

  it('shows the car section and original-files notice when a vehicle document is uploaded', () => {
    const state = withDocument(initialDraft(), 'tarjeta', {
      vehicle: { brand: read('Nissan', true), version: read('Sense', true) },
    });
    const html = renderToStaticMarkup(
      createElement(ReviewStep, props({ state, uploadedSlots: ['tarjeta', 'ine'] })),
    );
    expect(html).toContain('Carro');
    expect(html).toContain('Se guardarán 2 archivos originales en la ficha.');
  });
});
