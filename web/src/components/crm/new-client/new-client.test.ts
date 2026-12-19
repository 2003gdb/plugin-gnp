import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { read } from '@/lib/crm/document-extraction/types';
import { MAX_POLICIES, parseNewClient } from '@/lib/crm/new-client';
import {
  addPolicy,
  edit,
  initialDraft,
  lookupQuery,
  policyOnlyDraft,
  selectExisting,
  selectVehicle,
  withDocument,
  withPerson,
  withPolicy,
} from './draft';
import { IntakeGender } from './intake-gender';
import { ReviewStep, type ReviewProps } from './review-step';
import { intakeSteps, stepProblem } from './intake-flow';
import { IntakeDataDisclosure } from './intake-summary';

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

  it('prefers the proof of address regardless of upload order and restores the INE on removal', () => {
    let state = withDocument(initialDraft(), 'domicilio', {
      person: { street: read('Calle Nueva', true) },
    });
    state = withPerson(state, { street: read('Calle Anterior', true) });
    expect(state.draft.person['street']).toBe('Calle Nueva');
    expect(state.alternatives['person.street']?.map((option) => option.source)).toEqual([
      'Comprobante',
      'INE',
    ]);
    expect(withDocument(state, 'domicilio', undefined).draft.person['street']).toBe(
      'Calle Anterior',
    );
    state = edit(state, { target: person, field: 'street' }, 'Domicilio confirmado');
    expect(withDocument(state, 'domicilio', undefined).draft.person['street']).toBe(
      'Domicilio confirmado',
    );
  });

  it('matches a policy within the client and reconciles the associated vehicle with its registration', () => {
    const updated_at = '2026-12-12T18:00:00Z';
    const state = initialDraft({
      person: { id: 'client', updated_at, street: 'Calle registrada' },
      policies: [
        {
          id: 'policy',
          updated_at,
          insurer: 'GNP',
          policy_number: 'A01',
          vehicle_id: 'car',
          line: 'autos',
          package: 'Limitada',
          people: [{ contact_id: 'client', role: 'contratante', name: 'Ana' }],
        },
      ],
      vehicles: [
        { id: 'car', updated_at, vin: null, plates: 'ABC123', version: 'Base' },
        { id: 'other', updated_at, vin: null, plates: 'XYZ456', version: 'Plus' },
      ],
    });
    let draft = withPolicy(state, {
      policy: {
        insurer: read('gnp', true),
        policy_number: read('a01', true),
        package: read('Amplia', true),
      },
      vehicle: { version: read('Deportivo', true) },
    });
    draft = withDocument(draft, 'tarjeta', { vehicle: { version: read('Sport', true) } });
    expect(draft.alternatives['fields.0.package']?.map((opt) => opt.value)).toEqual([
      'Amplia',
      'Limitada',
    ]);
    expect(draft.alternatives['vehicle.0.version']?.map((opt) => opt.value)).toEqual([
      'Sport',
      'Deportivo',
      'Base',
    ]);
    expect(draft.draft.policies[0]).toMatchObject({
      existingPolicyId: 'policy',
      existingVehicleId: 'car',
      vehicle: { version: 'Sport' },
    });
    expect(parseNewClient(draft.draft)).toMatchObject({
      ok: true,
      input: {
        expected_contact_updated_at: updated_at,
        document_policy_index: 0,
        document_vehicle_index: 0,
        policies: [
          { existing_policy: 'policy', vehicle_index: 0, expected_updated_at: updated_at },
        ],
        vehicles: [{ existing_vehicle: 'car', expected_updated_at: updated_at }],
      },
    });
    const other = selectVehicle(draft, 0, 'other');
    expect(other.alternatives['vehicle.0.version']?.map((opt) => opt.value)).toEqual([
      'Sport',
      'Deportivo',
      'Plus',
    ]);
    expect(selectVehicle(other, 0, '').draft.policies[0]?.existingVehicleId).toBeUndefined();
  });

  it('keeps an independently documented vehicle with a non-auto policy without linking the two', () => {
    let state = initialDraft({
      person: { id: 'client', updated_at: 'now' },
      policies: [],
      vehicles: [],
    });
    state = withPolicy(state, {
      policy: { line: read('vida', true), insurer: read('AXA', true) },
      vehicle: {},
    });
    state = withDocument(state, 'factura', {
      vehicle: { engine_number: read('X1252', true), version: read('Premium', true) },
    });
    const saved = parseNewClient(state.draft);
    expect(saved.ok && saved.input['vehicles']).toEqual([
      { engine_number: 'X1252', version: 'Premium' },
    ]);
    expect(saved.ok && saved.input['policies']).toEqual([{ line: 'vida', insurer: 'AXA' }]);
    state = withDocument(state, 'poliza', undefined);
    expect(parseNewClient(state.draft)).toMatchObject({
      ok: true,
      input: { vehicles: [{ version: 'Premium' }], policies: [] },
    });
  });

  it('allows up to the maximum number of policies', () => {
    let state = initialDraft();
    for (let i = 0; i < MAX_POLICIES + 2; i++) state = addPolicy(state);
    expect(state.draft.policies).toHaveLength(MAX_POLICIES);
  });

  it('matches on the policyholder but keeps their OCR data out of updates to an existing client', () => {
    const state = withPolicy(initialDraft(), {
      policy: { insurer: read('GNP', true), policy_number: read('00012345', true) },
      person: { first_names: read('Ana', false), last_name_1: read('Gómez', false) },
      vehicle: {},
    });
    expect(lookupQuery(state.draft).fullName).toBe('Ana Gómez');
    const portfolio = { person: { id: 'client', updated_at: 'now' }, policies: [], vehicles: [] };
    const matched = selectExisting(state, 'client', portfolio);
    const withIne = withPerson(matched, { first_names: read('Otro nombre', true) });
    expect(policyOnlyDraft(withIne).draft).toMatchObject({
      existingContactId: 'client',
      person: {},
      policies: [{ fields: { insurer: 'GNP', policy_number: '00012345' } }],
    });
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
  it('keeps INE gender out of the draft payload until explicitly chosen and survives document updates', () => {
    let state = withPerson(initialDraft(), {
      first_names: read('Ana', true),
      curp: read('GOMA900215MDFRRN04', true),
      gender: read('femenino', true),
    });
    expect(state.draft.person['gender']).toBeUndefined();
    const unsaved = parseNewClient({
      ...state.draft,
      phone: { countryCode: '52', number: '5512345678' },
    });
    expect(unsaved.ok && unsaved.input['person']).not.toHaveProperty('gender');

    const suggestedHtml = renderToStaticMarkup(
      createElement(IntakeGender, { state, onEdit: () => undefined }),
    );
    expect(suggestedHtml).toContain('aria-label="Sugerencia: Mujer. Confirmar"');
    expect(suggestedHtml).toContain('border-dashed');

    state = edit(state, { target: person, field: 'gender' }, 'masculino');
    state = withPerson(state, { first_names: read('Ana', true), gender: read('femenino', true) });
    const saved = parseNewClient({
      ...state.draft,
      phone: { countryCode: '52', number: '5512345678' },
    });
    expect(saved.ok && saved.input['person']).toMatchObject({ gender: 'masculino' });

    const moral = selectExisting(state, 'company-id', {
      person: { id: 'company-id', updated_at: '2026-12-18T00:00:00Z', person_type: 'moral' },
      policies: [],
      vehicles: [],
    });
    expect(moral.manual.person['gender']).toBeUndefined();
    expect(
      renderToStaticMarkup(createElement(IntakeGender, { state: moral, onEdit: () => undefined })),
    ).toBe('');

    const cleared = edit(state, { target: person, field: 'gender' }, '');
    expect(
      renderToStaticMarkup(
        createElement(IntakeGender, { state: cleared, onEdit: () => undefined }),
      ),
    ).not.toContain('border-dashed');

    const conflicted = withPerson(initialDraft(), {
      first_names: read('Ana', true),
      gender: read('X', false),
    });
    expect(
      renderToStaticMarkup(
        createElement(IntakeGender, { state: conflicted, onEdit: () => undefined }),
      ),
    ).not.toContain('border-dashed');
  });

  it('sends null when clearing gender on an existing client only with a revision timestamp', () => {
    const id = '0f9a1c5e-8d1b-4b7e-9f2a-3c4d5e6f7a8b';
    const cleared = parseNewClient({
      person: { gender: '' },
      phone: { countryCode: '52', number: '' },
      policies: [],
      existingContactId: id,
      contactUpdatedAt: '2026-12-18T00:00:00Z',
    });
    expect(cleared).toEqual({
      ok: true,
      input: {
        person: { gender: null },
        vehicles: [],
        policies: [],
        existing_contact: id,
        expected_contact_updated_at: '2026-12-18T00:00:00Z',
      },
    });
    expect(
      parseNewClient({
        person: { gender: '' },
        phone: { countryCode: '52', number: '' },
        policies: [],
        existingContactId: id,
      }),
    ).toEqual({ ok: false, error: 'Recarga la ficha antes de cambiar el género.' });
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

describe('guided intake', () => {
  it('only mounts manual inputs after the agent opens them', () => {
    const markup = (open: boolean): string =>
      renderToStaticMarkup(
        createElement(IntakeDataDisclosure, {
          open,
          preview: 'Ana Gómez',
          label: 'Continuar sin archivo',
          onToggle: () => undefined,
          children: createElement('input', { 'aria-label': 'Teléfono' }),
        }),
      );
    expect(markup(false)).toContain('Continuar sin archivo');
    expect(markup(false)).not.toContain('<input');
    expect(markup(true)).toContain('aria-label="Teléfono"');
  });

  it('keeps the policy route short for existing clients and includes profile steps for new clients', () => {
    expect(intakeSteps('policy', false)).toEqual(['file', 'match', 'review']);
    expect(intakeSteps('policy', true)).toEqual([
      'file',
      'match',
      'identity',
      'address',
      'vehicle',
      'review',
    ]);
    expect(intakeSteps('client', false)).toEqual([
      'identity',
      'address',
      'vehicle',
      'policy',
      'review',
    ]);
  });

  it('blocks an empty policy on an existing client and allows an optional policy in client intake', () => {
    const draft = initialDraft({
      person: { id: 'client', updated_at: 'now' },
      policies: [],
      vehicles: [],
    }).draft;
    expect(stepProblem('review', draft, { mode: 'policy', hasPolicyFile: false })).toBe(
      'Escribe la aseguradora de la póliza.',
    );
    expect(stepProblem('review', draft, { mode: 'client', hasPolicyFile: false })).toBeUndefined();
  });
});

describe('review step', () => {
  it('shows the card sections, a required phone with +52 and Confirmar', () => {
    const html = renderToStaticMarkup(createElement(ReviewStep, props()));
    for (const text of [
      'Persona',
      'Contacto',
      'Domicilio',
      'Datos de la póliza',
      'Vigencia',
      'Confirmar',
      'Teléfono',
    ])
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
