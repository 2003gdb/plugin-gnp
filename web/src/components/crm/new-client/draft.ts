// A fresh review is assembled from the agent's edits, current reads and the selected client's record.
// Keeping those inputs separate makes replacing a document or changing vehicles reversible.
import { carrierPolicyKey, insurerKey } from '@/lib/crm/carrier-keys';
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
import type { PersonView, PolicyView, VehicleView } from '@/lib/crm/portfolio-types';
import { realPlateKey } from '@/lib/crm/vehicle-status';
import { crossCheck, disagree } from './cross-check';
import { withRfcBirthDate } from './rfc-birth-date';
import type { Slot } from './use-document-reader';

export type Target = { group: 'person' } | { group: 'fields' | 'vehicle'; index: number };
type Reads = Readonly<Partial<Record<string, ReadValue>>>;
export interface SourceData {
  person?: Reads;
  fields?: Reads;
  vehicle?: Reads;
}
type Values = Record<string, string>;
export interface Choice {
  source: string;
  value: string;
}

type SavedRow<T extends { id: string; updated_at: string }, K extends keyof T> = Pick<
  T,
  'id' | 'updated_at' | K
> &
  Partial<T>;
interface ReviewPortfolio {
  person: SavedRow<PersonView, never>;
  policies: readonly SavedRow<
    PolicyView,
    'insurer' | 'policy_number' | 'people' | 'vehicle_id' | 'line'
  >[];
  vehicles: readonly SavedRow<VehicleView, 'vin' | 'plates'>[];
}

export interface DraftInputs {
  manual: NewClientDraft;
  documents: Partial<Record<Slot, SourceData | undefined>>;
  portfolio?: ReviewPortfolio | undefined;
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
export const PRIORITY: readonly Slot[] = ['domicilio', 'tarjeta', 'factura', 'ine', 'poliza'];
const normalize = (value: string | null | undefined): string => (value ?? '').trim().toLowerCase();
const serial = (value: string | null | undefined): string => normalize(value).replace(/\s|-/gu, '');

export const GROUP_FIELDS = {
  person: PERSON_FIELDS,
  fields: POLICY_FIELDS,
  vehicle: VEHICLE_FIELDS,
};

function sourceChoices(state: DraftState, target: Target, field: string) {
  if (target.group !== 'person' && target.index !== 0) return [];
  return PRIORITY.flatMap((slot) => {
    if (slot === 'poliza' && target.group === 'person' && state.portfolio !== undefined) return [];
    const reading = state.documents[slot]?.[target.group]?.[field];
    return reading === undefined ? [] : [{ source: SOURCE_LABELS[slot], ...reading }];
  });
}

type Stored = Readonly<Record<string, unknown>>;

function readGroup(
  state: DraftState,
  target: Target,
  inputs: { manual: Values; current?: Stored | undefined },
): Values {
  const values = { ...inputs.manual };
  for (const field of GROUP_FIELDS[target.group]) {
    // Document gender belongs to the selector until the agent explicitly chooses a value.
    if (target.group === 'person' && field === 'gender') continue;
    const key = fieldKey(target, field);
    const sources = sourceChoices(state, target, field);
    const choices: Choice[] = sources.map(({ source, value }) => ({ source, value }));
    const stored = inputs.current?.[field];
    if (typeof stored === 'number' || (typeof stored === 'string' && stored.trim() !== '')) {
      state.saved[key] = String(stored);
      choices.push({ source: 'Ficha actual', value: String(stored) });
    }
    const checked = crossCheck(field, sources);
    if (checked !== undefined && values[field] === undefined) {
      values[field] = checked.value;
      if (checked.status === 'revisar') state.review.add(key);
    }
    const options = choices.map((choice) => choice.value);
    if (disagree(field, options)) state.alternatives[key] = choices;
  }
  return values;
}

function matchingVehicle(
  state: DraftState,
  index: number,
  input: { fields: Values; policyCar?: string | null | undefined },
) {
  const cars = state.portfolio?.vehicles ?? [];
  const choice = state.vehicleSelections[index];
  if (choice !== undefined) return cars.find((car) => car.id === choice);
  const linked = cars.find((car) => car.id === input.policyCar);
  if (linked !== undefined) return linked;
  const vin = serial(input.fields['vin']);
  const plate = realPlateKey(input.fields['plates']);
  const matches = cars.filter(
    (car) =>
      (vin !== '' && serial(car.vin) === vin) ||
      (plate !== null && realPlateKey(car.plates) === plate),
  );
  return matches.length === 1 ? matches[0] : undefined;
}

function matchingPolicy(portfolio: ReviewPortfolio | undefined, fields: Values) {
  const insurer = fields['insurer'];
  const number = fields['policy_number'];
  const key = carrierPolicyKey(insurer, number);
  if (portfolio === undefined || key === '' || insurerKey(insurer) === '') return undefined;
  const policies = portfolio.policies.filter((p) =>
    p.people.some(
      (person) => person.contact_id === portfolio.person.id && person.role === 'contratante',
    ),
  );
  const exact = policies.find((p) => carrierPolicyKey(p.insurer, p.policy_number) === key);
  const caseInsensitive = policies.filter(
    (p) => carrierPolicyKey(p.insurer, p.policy_number).toLowerCase() === key.toLowerCase(),
  );
  return exact ?? (caseInsensitive.length === 1 ? caseInsensitive[0] : undefined);
}

function reviewPolicy(state: DraftState, item: NewClientDraft['policies'][number], index: number) {
  const target = { group: 'fields', index } as const;
  const carTarget = { group: 'vehicle', index } as const;
  const fields = readGroup(state, target, { manual: item.fields });
  const policy = matchingPolicy(state.portfolio, fields);
  const reviewedFields =
    policy === undefined
      ? fields
      : readGroup(state, target, { manual: item.fields, current: policy });
  if (policy?.line != null && reviewedFields['line'] === undefined)
    reviewedFields['line'] = policy.line;
  const vehicle = readGroup(state, carTarget, { manual: item.vehicle });
  const car = matchingVehicle(state, index, { fields: vehicle, policyCar: policy?.vehicle_id });
  const standalone =
    item.standaloneVehicle === true ||
    (index === 0 &&
      [state.documents.tarjeta, state.documents.factura].some((doc) => doc !== undefined));
  return {
    fields: reviewedFields,
    vehicle:
      car === undefined
        ? vehicle
        : readGroup(state, carTarget, { manual: item.vehicle, current: car }),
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
  const person = withRfcBirthDate(
    readGroup(
      state,
      { group: 'person' },
      { manual: inputs.manual.person, current: inputs.portfolio?.person },
    ),
    { policyRfc: inputs.documents.poliza?.person?.['rfc'], saved: inputs.portfolio?.person },
  );
  state.draft = {
    ...inputs.manual,
    person,
    policies: inputs.manual.policies.map((item, i) => reviewPolicy(state, item, i)),
  };
  return state;
}

export function restoreDraft(inputs: DraftInputs): DraftState {
  return assemble(inputs);
}

export function initialDraft(portfolio?: ReviewPortfolio): DraftState {
  return assemble({
    manual: {
      person: {},
      phone: { countryCode: DEFAULT_COUNTRY_CODE, number: '' },
      policies: [emptyPolicy()],
      ...(portfolio !== undefined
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
  portfolio?: ReviewPortfolio,
): DraftState {
  const { phone, policies } = state.manual;
  const person = { ...state.manual.person };
  if (id !== state.manual.existingContactId || portfolio?.person.person_type === 'moral') {
    delete person['gender'];
  }
  const manual = {
    person,
    phone,
    policies,
    ...(id === undefined ? {} : { existingContactId: id }),
    ...(portfolio !== undefined ? { contactUpdatedAt: portfolio.person.updated_at } : {}),
  };
  return assemble({ ...state, manual, portfolio, vehicleSelections: {} });
}

export function withDocument(
  state: DraftState,
  slot: Slot,
  reads: SourceData | undefined,
): DraftState {
  const documents = { ...state.documents, [slot]: reads };
  return assemble({ ...state, documents });
}

export function withPerson(state: DraftState, person: Reads): DraftState {
  return withDocument(state, 'ine', { person });
}

export function withPolicy(state: DraftState, reads: PolicyRead): DraftState {
  return withDocument(state, 'poliza', {
    fields: reads.policy,
    vehicle: reads.vehicle,
    ...(reads.person === undefined ? {} : { person: reads.person }),
  });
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

/** The short policy flow only saves the policy and its car on the selected client. */
export function policyOnlyDraft(state: DraftState): DraftState {
  return assemble({
    ...state,
    manual: {
      ...state.manual,
      person: {},
      phone: { countryCode: DEFAULT_COUNTRY_CODE, number: '' },
      policies: state.manual.policies.slice(0, 1),
    },
    documents: { poliza: state.documents.poliza },
  });
}
