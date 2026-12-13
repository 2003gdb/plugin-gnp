// A fresh review is assembled from the agent's edits, current reads and the selected client's record.
// Keeping those inputs separate makes replacing a document or changing vehicles reversible.
import { DEFAULT_COUNTRY_CODE } from '@/lib/crm/document-extraction/phone';
import type { PolicyRead, ReadValue } from '@/lib/crm/document-extraction/types';
import {
  MAX_POLICIES,
  PERSON_FIELDS,
  POLICY_FIELDS,
  VEHICLE_FIELDS,
  type ExistingQuery,
  type NewClientDraft,
} from '@/lib/crm/new-client';
import type { Portfolio } from '@/lib/crm/portfolio-types';
import { realPlateKey } from '@/lib/crm/vehicle-status';
import type { Slot } from './use-document-reader';

export type Target = { group: 'person' } | { group: 'fields' | 'vehicle'; index: number };
type Reads = Readonly<Partial<Record<string, ReadValue>>>;
interface SourceData { person?: Reads; fields?: Reads; vehicle?: Reads }
type Values = Record<string, string>;
export interface Choice { source: string; value: string }

interface DraftInputs {
  manual: NewClientDraft;
  documents: Partial<Record<Slot, SourceData>>;
  portfolio?: Portfolio | undefined;
  vehicleSelections: Record<number, string>;
}

export interface DraftState extends DraftInputs {
  draft: NewClientDraft;
  review: Set<string>;
  alternatives: Record<string, Choice[]>;
  saved: Values;
}

const emptyPolicy = (): NewClientDraft['policies'][number] => ({ fields: {}, vehicle: {} });

export const fieldKey = (target: Target, field: string): string =>
  target.group === 'person'
    ? `person.${field}`
    : `${target.group}.${String(target.index)}.${field}`;

const SOURCE_LABELS: Record<Slot, string> = {
  ine: 'INE',
  poliza: 'Póliza',
  domicilio: 'Comprobante',
  factura: 'Factura',
  tarjeta: 'Tarjeta de circulación',
};

// These documents describe the address or the vehicle directly and take precedence in the preview.
const PRIORITY: readonly Slot[] = ['domicilio', 'tarjeta', 'factura', 'ine', 'poliza'];
const normalize = (value: string | null | undefined): string => (value ?? '').trim().toLowerCase();
const serial = (value: string | null | undefined): string => normalize(value).replace(/\s|-/gu, '');

function readGroup(
  state: DraftState,
  target: Target,
  fields: readonly string[],
  manual: Values,
  current?: Readonly<Record<string, unknown>>,
): Values {
  const values: Values = { ...manual };
  for (const field of fields) {
    const key = fieldKey(target, field);
    const choices: Choice[] = [];
    let proposal: ReadValue | undefined;
    if (target.group === 'person' || target.index === 0) {
      for (const slot of PRIORITY) {
        const source = state.documents[slot]?.[target.group]?.[field];
        if (source === undefined) continue;
        proposal ??= source;
        choices.push({ source: SOURCE_LABELS[slot], value: source.value });
      }
    }
    const stored = current?.[field];
    if (typeof stored === 'string' || typeof stored === 'number') {
      const value = String(stored);
      if (value.trim() !== '') {
        state.saved[key] = value;
        choices.push({ source: 'Ficha actual', value });
      }
    }
    if (proposal !== undefined && manual[field] === undefined) {
      values[field] = proposal.value;
      if (proposal.status === 'revisar') state.review.add(key);
    }
    if (new Set(choices.map((choice) => normalize(choice.value))).size > 1) {
      state.alternatives[key] = choices;
    }
  }
  return values;
}

function matchingVehicle(
  state: DraftState,
  index: number,
  fields: Values,
  policyCar?: string | null,
) {
  const cars = state.portfolio?.vehicles ?? [];
  const choice = state.vehicleSelections[index];
  if (choice !== undefined) return cars.find((car) => car.id === choice);
  const linked = cars.find((car) => car.id === policyCar);
  if (linked !== undefined) return linked;
  const vin = serial(fields['vin']);
  const plate = realPlateKey(fields['plates']);
  const matches = cars.filter(
    (car) =>
      (vin !== '' && serial(car.vin) === vin) ||
      (plate !== null && realPlateKey(car.plates) === plate),
  );
  return matches.length === 1 ? matches[0] : undefined;
}

function reviewPolicy(state: DraftState, item: NewClientDraft['policies'][number], index: number) {
  const target = { group: 'fields', index } as const;
  const carTarget = { group: 'vehicle', index } as const;
  const fields = readGroup(state, target, POLICY_FIELDS, item.fields);
  const insurer = normalize(fields['insurer']);
  const number = normalize(fields['policy_number']);
  const policies = state.portfolio?.policies ?? [];
  const policy =
    number === '' || insurer === ''
      ? undefined
      : policies.find(
          (p) =>
            normalize(p.insurer) === insurer &&
            normalize(p.policy_number) === number &&
            p.people.some(
              (person) =>
                person.contact_id === state.portfolio?.person.id && person.role === 'contratante',
            ),
        );
  const reviewedFields =
    policy === undefined ? fields : readGroup(state, target, POLICY_FIELDS, item.fields, policy);
  if (policy?.line && reviewedFields['line'] === undefined) reviewedFields['line'] = policy.line;
  const vehicle = readGroup(state, carTarget, VEHICLE_FIELDS, item.vehicle);
  const car = matchingVehicle(state, index, vehicle, policy?.vehicle_id);
  const standalone =
    item.standaloneVehicle === true ||
    (index === 0 &&
      [state.documents.tarjeta, state.documents.factura].some((doc) => doc !== undefined));
  return {
    fields: reviewedFields,
    vehicle:
      car === undefined ? vehicle : readGroup(state, carTarget, VEHICLE_FIELDS, item.vehicle, car),
    ...(standalone ? { standaloneVehicle: true } : {}),
    ...(car === undefined ? {} : { existingVehicleId: car.id, vehicleUpdatedAt: car.updated_at }),
    ...(policy === undefined
      ? {}
      : { existingPolicyId: policy.id, policyUpdatedAt: policy.updated_at }),
  };
}

function assemble(inputs: DraftInputs): DraftState {
  const state: DraftState = {
    ...inputs,
    draft: inputs.manual,
    review: new Set(),
    alternatives: {},
    saved: {},
  };
  const person = readGroup(
    state,
    { group: 'person' },
    PERSON_FIELDS,
    inputs.manual.person,
    inputs.portfolio?.person,
  );
  state.draft = {
    ...inputs.manual,
    person,
    policies: inputs.manual.policies.map((item, i) => reviewPolicy(state, item, i)),
  };
  return state;
}

export function initialDraft(portfolio?: Portfolio): DraftState {
  return assemble({
    manual: {
      person: {},
      phone: { countryCode: DEFAULT_COUNTRY_CODE, number: '' },
      policies: [emptyPolicy()],
      ...(portfolio
        ? { existingContactId: portfolio.person.id, contactUpdatedAt: portfolio.person.updated_at }
        : {}),
    },
    documents: {},
    vehicleSelections: {},
    portfolio,
  });
}

export function selectExisting(
  state: DraftState,
  id: string | undefined,
  portfolio?: Portfolio,
): DraftState {
  const { person, phone, policies } = state.manual;
  const manual = {
    person,
    phone,
    policies,
    ...(id === undefined ? {} : { existingContactId: id }),
    ...(portfolio ? { contactUpdatedAt: portfolio.person.updated_at } : {}),
  };
  return assemble({ ...state, manual, portfolio, vehicleSelections: {} });
}

export function withDocument(
  state: DraftState,
  slot: Slot,
  reads: SourceData | undefined,
): DraftState {
  const documents = { ...state.documents };
  if (reads === undefined) delete documents[slot];
  else documents[slot] = reads;
  return assemble({ ...state, documents });
}

export function withPerson(state: DraftState, person: Reads): DraftState {
  return withDocument(state, 'ine', { person });
}

export function withPolicy(state: DraftState, reads: PolicyRead): DraftState {
  return withDocument(state, 'poliza', { fields: reads.policy, vehicle: reads.vehicle });
}

export function edit(
  state: DraftState,
  at: { target: Target; field: string },
  value: string,
): DraftState {
  const { target, field } = at;
  const manual = { ...state.manual };
  if (target.group === 'person') manual.person = { ...manual.person, [field]: value };
  else
    manual.policies = manual.policies.map((item, i) =>
      i !== target.index
        ? item
        : {
            ...item,
            [target.group]: { ...item[target.group], [field]: value },
            ...(target.group === 'vehicle' ? { standaloneVehicle: true } : {}),
          },
    );
  return assemble({ ...state, manual });
}

export function changePhone(
  state: DraftState,
  part: 'number' | 'countryCode',
  value: string,
): DraftState {
  return assemble({
    ...state,
    manual: { ...state.manual, phone: { ...state.manual.phone, [part]: value } },
  });
}

export function selectVehicle(state: DraftState, index: number, id: string): DraftState {
  return assemble({ ...state, vehicleSelections: { ...state.vehicleSelections, [index]: id } });
}

export function addPolicy(state: DraftState): DraftState {
  if (state.manual.policies.length >= MAX_POLICIES) return state;
  return assemble({
    ...state,
    manual: { ...state.manual, policies: [...state.manual.policies, emptyPolicy()] },
  });
}

/** Fields that tell whether the client is already in the agent's list. */
export function lookupQuery(draft: NewClientDraft): ExistingQuery {
  const p = draft.person;
  const fullName = [p['first_names'], p['last_name_1'], p['last_name_2']]
    .filter((part) => part !== undefined && part.trim() !== '')
    .join(' ');
  return {
    curp: p['curp'] ?? '',
    rfc: p['rfc'] ?? '',
    phone: draft.phone,
    policyNumbers: draft.policies.map((policy) => policy.fields['policy_number'] ?? ''),
    fullName,
  };
}
