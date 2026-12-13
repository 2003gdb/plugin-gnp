import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { read } from '@/lib/crm/document-extraction/types';
import { MAX_POLICIES } from '@/lib/crm/new-client';
import { addPolicy, edit, initialDraft, lookupQuery, withPerson, withPolicy } from './draft';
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
});
