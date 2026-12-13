import { describe, expect, it } from 'vitest';
import {
  existingQuerySchema,
  MAX_VEHICLES,
  newClientDraftSchema,
  parseNewClient,
  type NewClientDraft,
} from './new-client';

const base: NewClientDraft = {
  person: {
    first_names: 'Ana',
    last_name_1: 'Gómez',
    curp: 'goma900215mdfrrn09',
    birth_date: '1990-02-15',
  },
  phone: { countryCode: '52', number: '55 1234 5678' },
  policies: [],
};

describe('parseNewClient', () => {
  it('types the person like the client card and stores the phone as E.164', () => {
    expect(parseNewClient(base)).toEqual({
      ok: true,
      input: {
        person: {
          first_names: 'Ana',
          last_name_1: 'Gómez',
          curp: 'GOMA900215MDFRRN09',
          birth_date: '1990-02-15',
          phone: '+525512345678',
        },
        vehicles: [],
        policies: [],
      },
    });
  });

  it('requires a phone and a name for a new client', () => {
    expect(parseNewClient({ ...base, phone: { countryCode: '52', number: '' } })).toEqual({
      ok: false,
      error: 'Escribe el teléfono del cliente.',
    });
    expect(parseNewClient({ ...base, person: { email: 'a@example.invalid' } })).toEqual({
      ok: false,
      error: 'Escribe el nombre del cliente.',
    });
  });

  it('links an auto policy to its car and keeps a life policy without one', () => {
    const parsed = parseNewClient({
      ...base,
      policies: [
        {
          fields: { line: 'autos', insurer: 'GNP', total_premium: '$15,763.50' },
          vehicle: { brand: 'Nissan', vin: '1m8gdm9axkp042788', model_year: '2021' },
        },
        { fields: { line: 'vida', insurer: 'AXA' }, vehicle: { brand: 'ignored' } },
        { fields: { insurer: '' }, vehicle: {} },
      ],
    });
    expect(parsed.ok && parsed.input).toMatchObject({
      vehicles: [{ brand: 'Nissan', vin: '1M8GDM9AXKP042788', model_year: 2021 }],
      policies: [
        { line: 'autos', insurer: 'GNP', total_premium: 15763.5, vehicle_index: 0 },
        { line: 'vida', insurer: 'AXA' },
      ],
    });
  });

  it('asks for the insurer and reports a field it cannot type', () => {
    expect(
      parseNewClient({ ...base, policies: [{ fields: { policy_number: 'X1' }, vehicle: {} }] }),
    ).toEqual({
      ok: false,
      error: 'Póliza 1: escribe la aseguradora.',
    });
    expect(
      parseNewClient({ ...base, person: { ...base.person, birth_date: '15/02/1990' } }),
    ).toEqual({
      ok: false,
      error: 'Fecha de nacimiento: Fecha no válida.',
    });
  });

  it('completes an existing client without requiring phone or name, and never sends unknown fields', () => {
    const id = '0f9a1c5e-8d1b-4b7e-9f2a-3c4d5e6f7a8b';
    const parsed = parseNewClient({
      person: { email: 'ana@example.invalid', wa_id: '5215500000000', name: 'X' },
      phone: { countryCode: '52', number: '' },
      policies: [],
      existingContactId: id,
    });
    expect(parsed).toEqual({
      ok: true,
      input: {
        person: { email: 'ana@example.invalid' },
        vehicles: [],
        policies: [],
        existing_contact: id,
      },
    });
  });

  it('caps the number of policies at the boundary', () => {
    const many = Array.from({ length: 6 }, () => ({ fields: {}, vehicle: {} }));
    expect(newClientDraftSchema.safeParse({ ...base, policies: many }).success).toBe(false);
  });

  it('caps the cars at MAX_VEHICLES, the limit the database enforces', () => {
    const auto = (brand: string) => ({
      fields: { line: 'autos', insurer: 'GNP' },
      vehicle: { brand },
    });
    const cars = (n: number) => Array.from({ length: n }, (_, i) => auto(`Marca ${String(i)}`));
    expect(MAX_VEHICLES).toBe(3);
    expect(parseNewClient({ ...base, policies: cars(4) })).toEqual({
      ok: false,
      error: 'Máximo 3 carros por alta.',
    });
    const three = parseNewClient({ ...base, policies: cars(3) });
    expect(three.ok && three.input['vehicles']).toHaveLength(3);
    // A fourth auto policy without a car stays within the limit.
    const noCar = { fields: { line: 'autos', insurer: 'GNP' }, vehicle: {} };
    expect(parseNewClient({ ...base, policies: [...cars(3), noCar] }).ok).toBe(true);
  });

  it('allows registering a standalone car with version before any policy, and includes documents', () => {
    const agent = '20000000-0000-4000-8000-000000000001';
    const file = '20000000-0000-4000-8000-000000000009';
    const parsed = parseNewClient({
      ...base,
      policies: [
        {
          fields: {},
          vehicle: { brand: 'Nissan', version: 'Advance CVT', plates: 'ABC123A', model_year: '2023' },
          standaloneVehicle: true,
        },
      ],
      documents: [
        {
          kind: 'tarjeta',
          path: `${agent}/${file}.jpg`,
          name: 'tarjeta.jpg',
          mime: 'image/jpeg',
          size: 2048,
        },
      ],
    });
    expect(parsed.ok && parsed.input).toMatchObject({
      vehicles: [{ brand: 'Nissan', version: 'Advance CVT', plates: 'ABC123A', model_year: 2023 }],
      policies: [],
      document_vehicle_index: 0,
      documents: [
        {
          kind: 'tarjeta',
          path: `${agent}/${file}.jpg`,
          name: 'tarjeta.jpg',
          mime: 'image/jpeg',
          size: 2048,
        },
      ],
    });
  });
});

describe('existingQuerySchema', () => {
  const query = {
    curp: '',
    rfc: '',
    fullName: 'Ana Gómez',
    policyNumbers: [''],
    phone: { countryCode: '52', number: '5512345678' },
  };

  it('accepts what the screen sends and rejects oversized or malformed input', () => {
    expect(existingQuerySchema.safeParse(query).success).toBe(true);
    for (const bad of [
      { ...query, curp: 'X'.repeat(19) },
      { ...query, rfc: 'X'.repeat(14) },
      { ...query, fullName: 'X'.repeat(201) },
      { ...query, policyNumbers: Array.from({ length: 6 }, () => '1') },
      { ...query, policyNumbers: ['X'.repeat(41)] },
      { ...query, phone: { countryCode: '123456', number: '1' } },
      { ...query, phone: { countryCode: '52', number: '1'.repeat(31) } },
      { ...query, policyNumbers: [7] },
      null,
    ])
      expect(existingQuerySchema.safeParse(bad).success).toBe(false);
  });
});
