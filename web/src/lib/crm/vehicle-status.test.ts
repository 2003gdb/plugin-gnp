import { describe, expect, it } from 'vitest';
import type { PolicyView, VehicleView } from './portfolio-types';
import {
  boundedEditDistance,
  diffTextSegments,
  findDuplicateVehicleGroups,
  realPlateKey,
  vehicleInsuranceStatus,
} from './vehicle-status';

const TODAY = '2026-12-10';

function makeVehicle(overrides: Partial<VehicleView> = {}): VehicleView {
  return {
    id: 'v1',
    agent_id: 'a1',
    contact_id: 'c1',
    vin: '3GMCJ7CE4HL248459',
    plates: 'C75ASW',
    engine_number: null,
    brand: 'CHEVROLET',
    sub_brand: null,
    version: null,
    description: 'TRAX LS 5V STD.',
    model_year: 2017,
    vehicle_type: 'automovil',
    origin: 'residentes',
    use: null,
    circulation_state: null,
    verification_due_on: null,
    gnp_catalog_key: null,
    insured: true,
    extra: {},
    source: null,
    created_at: '2026-12-02T05:12:25Z',
    updated_at: '2026-12-02T05:12:25Z',
    ...overrides,
  };
}

function makePolicy(
  overrides: Partial<
    Pick<PolicyView, 'vehicle_id' | 'cancelled' | 'cancel_date' | 'end_on' | 'carrier_state'>
  > = {},
) {
  return {
    vehicle_id: 'v1',
    cancelled: false,
    cancel_date: null,
    end_on: '2027-11-17',
    carrier_state: undefined,
    ...overrides,
  };
}

describe('vehicleInsuranceStatus', () => {
  it('marks a vehicle with an active non-cancelled policy as Asegurado', () => {
    const v = makeVehicle({ id: 'v-good', insured: true });
    expect(vehicleInsuranceStatus(v, [makePolicy({ vehicle_id: 'v-good' })], TODAY)).toEqual({
      kind: 'asegurado',
      label: 'Asegurado',
      tone: 'green',
      activePolicyCount: 1,
      totalPolicyCount: 1,
    });
  });

  it('marks a vehicle with only cancelled or expired policies as No asegurado even when vehicles.insured is true', () => {
    const vCancelled = makeVehicle({ id: 'v-bad', insured: true });
    expect(
      vehicleInsuranceStatus(
        vCancelled,
        [makePolicy({ vehicle_id: 'v-bad', cancelled: true })],
        TODAY,
      ),
    ).toMatchObject({ kind: 'no_asegurado', label: 'No asegurado', tone: 'red' });

    expect(
      vehicleInsuranceStatus(
        vCancelled,
        [makePolicy({ vehicle_id: 'v-bad', end_on: '2026-11-01' })],
        TODAY,
      ),
    ).toMatchObject({ kind: 'no_asegurado', label: 'No asegurado', tone: 'red' });

    expect(
      vehicleInsuranceStatus(
        vCancelled,
        [
          makePolicy({
            vehicle_id: 'v-bad',
            carrier_state: { state: 'cancelada', urgencyDays: null, urgencyReason: 'Cancelada' },
          }),
        ],
        TODAY,
      ),
    ).toMatchObject({ kind: 'no_asegurado', label: 'No asegurado', tone: 'red' });
  });

  it('marks a vehicle with no linked policy as No asegurado (gray)', () => {
    const v = makeVehicle({ id: 'v-orphan' });
    expect(vehicleInsuranceStatus(v, [], TODAY)).toEqual({
      kind: 'no_asegurado',
      label: 'No asegurado',
      tone: 'gray',
      activePolicyCount: 0,
      totalPolicyCount: 0,
    });
  });
});

describe('findDuplicateVehicleGroups', () => {
  it('detects Juan Carlos Gallardo duplicate by same plates and recommends keeping the insured car', () => {
    const vBad = makeVehicle({ id: 'v-bad', vin: '36NCJ7CE4HL248459', plates: 'C75ASW' });
    const vGood = makeVehicle({ id: 'v-good', vin: '3GMCJ7CE4HL248459', plates: 'C75ASW' });
    const groups = findDuplicateVehicleGroups(
      [vBad, vGood],
      [
        makePolicy({ vehicle_id: 'v-bad', cancelled: true }),
        makePolicy({ vehicle_id: 'v-good', cancelled: false }),
      ],
      TODAY,
    );

    expect(groups).toHaveLength(1);
    expect(groups[0]?.recommendedKeepId).toBe('v-good');
    expect(groups[0]?.reason).toBe('same_plates');
    expect(groups[0]?.diffs).toEqual([
      {
        field: 'vin',
        label: 'Número de serie',
        values: [
          { vehicleId: 'v-bad', value: '36NCJ7CE4HL248459' },
          { vehicleId: 'v-good', value: '3GMCJ7CE4HL248459' },
        ],
      },
    ]);
  });

  it('ignores placeholder plates like EN TRAMITE unless VINs are within 2 edits', () => {
    expect(realPlateKey('EN TRAMITE')).toBeNull();
    expect(realPlateKey('SIN PLACAS')).toBeNull();
    expect(realPlateKey('C75-ASW')).toBe('C75ASW');
    expect(boundedEditDistance('3MDDJBDVXTM548933', '3NDDJBDVXTM548933', 2)).toBe(1);

    const distinctNewCar1 = makeVehicle({
      id: 'n1',
      plates: 'EN TRAMITE',
      vin: '1HGCM82633A004352',
    });
    const distinctNewCar2 = makeVehicle({
      id: 'n2',
      plates: 'EN TRAMITE',
      vin: 'WBA3A5C50CF256987',
    });
    expect(findDuplicateVehicleGroups([distinctNewCar1, distinctNewCar2], [], TODAY)).toEqual([]);

    const typoNewCar1 = makeVehicle({ id: 'm1', plates: 'EN TRAMITE', vin: '3MDDJBDVXTM548933' });
    const typoNewCar2 = makeVehicle({ id: 'm2', plates: 'EN TRAMITE', vin: '3NDDJBDVXTM548933' });
    const matched = findDuplicateVehicleGroups([typoNewCar1, typoNewCar2], [], TODAY);
    expect(matched).toHaveLength(1);
    expect(matched[0]?.reason).toBe('similar_vin');
  });

  it('highlights differing characters in similar VINs so typos stand out on the alert', () => {
    expect(diffTextSegments('3GMCJ7CE4HL248459', '36NCJ7CE4HL248459')).toEqual([
      { text: '3', diff: false },
      { text: 'GM', diff: true },
      { text: 'CJ7CE4HL248459', diff: false },
    ]);
    expect(diffTextSegments('36NCJ7CE4HL248459', '3GMCJ7CE4HL248459')).toEqual([
      { text: '3', diff: false },
      { text: '6N', diff: true },
      { text: 'CJ7CE4HL248459', diff: false },
    ]);
    expect(diffTextSegments('SAME', 'SAME')).toEqual([{ text: 'SAME', diff: false }]);
  });
});
