// The "+ Nuevo cliente" draft while the agent reviews it: values, which ones to look at ("Revisa") and
// which ones the agent already typed. A later reading never overwrites what the agent typed.
import { DEFAULT_COUNTRY_CODE } from '@/lib/crm/document-extraction/phone';
import type { PolicyRead, ReadValue } from '@/lib/crm/document-extraction/types';
import { MAX_POLICIES, type ExistingQuery, type NewClientDraft } from '@/lib/crm/new-client';

export interface DraftState {
  readonly draft: NewClientDraft;
  /** Keys (see `fieldKey`) of values read with doubt: the screen marks them "Revisa". */
  readonly review: ReadonlySet<string>;
  /** Keys the agent typed: a new reading leaves them alone. */
  readonly touched: ReadonlySet<string>;
}

/** Where a value lives: the person, or one policy's own fields or its car. */
export type Target = { group: 'person' } | { group: 'fields' | 'vehicle'; index: number };

export const fieldKey = (target: Target, field: string): string =>
  target.group === 'person'
    ? `person.${field}`
    : `${target.group}.${String(target.index)}.${field}`;

const emptyPolicy = (): NewClientDraft['policies'][number] => ({ fields: {}, vehicle: {} });

export const initialDraft = (): DraftState => ({
  draft: {
    person: {},
    phone: { countryCode: DEFAULT_COUNTRY_CODE, number: '' },
    policies: [emptyPolicy()],
  },
  review: new Set(),
  touched: new Set(),
});

type Reads = Readonly<Partial<Record<string, ReadValue>>>;
type Values = Record<string, string>;

/** Read values into one group, except the ones the agent typed. */
function fill(state: DraftState, target: Target, reads: Reads): [Values, Set<string>] {
  const values = { ...valuesOf(state.draft, target) };
  const review = new Set(state.review);
  for (const [field, read] of Object.entries(reads)) {
    const key = fieldKey(target, field);
    if (read === undefined || state.touched.has(key)) continue;
    values[field] = read.value;
    if (read.status === 'revisar') review.add(key);
    else review.delete(key);
  }
  return [values, review];
}

function valuesOf(draft: NewClientDraft, target: Target): Values {
  if (target.group === 'person') return draft.person;
  return draft.policies[target.index]?.[target.group] ?? {};
}

function withValues(draft: NewClientDraft, target: Target, values: Values): NewClientDraft {
  if (target.group === 'person') return { ...draft, person: values };
  const policies = draft.policies.map((policy, i) =>
    i === target.index ? { ...policy, [target.group]: values } : policy,
  );
  return { ...draft, policies };
}

/** The person as read from the INE. */
export function withPerson(state: DraftState, reads: Reads): DraftState {
  const target: Target = { group: 'person' };
  const [values, review] = fill(state, target, reads);
  return { ...state, draft: withValues(state.draft, target, values), review };
}

/** The first policy and its car, as read from the policy document. */
export function withPolicy(state: DraftState, read: PolicyRead): DraftState {
  const fields: Target = { group: 'fields', index: 0 };
  const car: Target = { group: 'vehicle', index: 0 };
  const [policy, review] = fill(state, fields, read.policy);
  const afterPolicy = { ...state, draft: withValues(state.draft, fields, policy), review };
  const [vehicle, carReview] = fill(afterPolicy, car, read.vehicle);
  return { ...afterPolicy, draft: withValues(afterPolicy.draft, car, vehicle), review: carReview };
}

/** The agent typed a value: it is theirs now, and no longer marked "Revisa". */
export function edit(
  state: DraftState,
  at: { target: Target; field: string },
  value: string,
): DraftState {
  const key = fieldKey(at.target, at.field);
  const values = { ...valuesOf(state.draft, at.target), [at.field]: value };
  const review = new Set(state.review);
  review.delete(key);
  return {
    draft: withValues(state.draft, at.target, values),
    review,
    touched: new Set(state.touched).add(key),
  };
}

export function addPolicy(state: DraftState): DraftState {
  if (state.draft.policies.length >= MAX_POLICIES) return state;
  return {
    ...state,
    draft: { ...state.draft, policies: [...state.draft.policies, emptyPolicy()] },
  };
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
