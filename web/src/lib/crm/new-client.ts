// "+ Nuevo cliente": the draft the agent reviews and confirms, and its translation into the single
// portfolio_create_client call. Shared by the screen and the server; the server validates it again.
import { z } from 'zod';
import type { Json } from '@/types/database';
import { toE164 } from './document-extraction/phone';
import { fieldDef, parseFieldValue, type Entity } from './portfolio-fields';

export const PERSON_FIELDS = [
  'first_names',
  'last_name_1',
  'last_name_2',
  'birth_date',
  'gender',
  'curp',
  'rfc',
  'email',
  'street',
  'ext_number',
  'int_number',
  'colony',
  'postal_code',
  'municipality',
  'state',
  'country',
] as const;
export const POLICY_FIELDS = [
  'line',
  'insurer',
  'policy_number',
  'start_on',
  'end_on',
  'package',
  'payment_frequency',
  'total_premium',
] as const;
export const VEHICLE_FIELDS = ['brand', 'description', 'model_year', 'vin', 'plates'] as const;
export const MAX_POLICIES = 5;
/** portfolio_create_client rejects more cars than this in one call. */
export const MAX_VEHICLES = 3;

const values = z.record(z.string(), z.string().max(300));
export const newClientDraftSchema = z.object({
  person: values,
  phone: z.object({ countryCode: z.string().max(5), number: z.string().max(30) }),
  policies: z.array(z.object({ fields: values, vehicle: values })).max(MAX_POLICIES),
  existingContactId: z.uuid().optional(),
});
export type NewClientDraft = z.infer<typeof newClientDraftSchema>;

/** A client of the agent who may be the one being added, and why the screen suggests them. */
export interface ExistingClient {
  readonly id: string;
  readonly name: string;
  readonly reason: string;
}

export interface ExistingQuery {
  readonly curp: string;
  readonly rfc: string;
  readonly phone: { readonly countryCode: string; readonly number: string };
  readonly policyNumbers: readonly string[];
  readonly fullName: string;
}

/** The lookup arrives from the browser: the server checks its shape again before querying. */
export const existingQuerySchema = z.object({
  curp: z.string().max(18),
  rfc: z.string().max(13),
  phone: z.object({ countryCode: z.string().max(5), number: z.string().max(30) }),
  policyNumbers: z.array(z.string().max(40)).max(MAX_POLICIES),
  fullName: z.string().max(200),
});

export type ParsedNewClient =
  { ok: true; input: Record<string, Json> } | { ok: false; error: string };

type Typed = { ok: true; fields: Record<string, Json> } | { ok: false; error: string };

/** Only the listed fields, each typed like an edit in the client card; empty ones are left out. */
function typed(entity: Entity, allowed: readonly string[], raw: Record<string, string>): Typed {
  const fields: Record<string, Json> = {};
  for (const field of allowed) {
    const def = fieldDef(entity, field);
    const value = raw[field] ?? '';
    if (def === undefined || value.trim() === '') continue;
    const parsed = parseFieldValue(def, value);
    if (!parsed.ok) return { ok: false, error: `${def.label}: ${parsed.error}` };
    fields[field] = parsed.value;
  }
  return { ok: true, fields };
}

const isFilled = (raw: Record<string, string>): boolean =>
  Object.values(raw).some((value) => value.trim() !== '');

function person(draft: NewClientDraft): Typed {
  const fields = typed('contact', PERSON_FIELDS, draft.person);
  if (!fields.ok) return fields;
  const phone = toE164(draft.phone.countryCode, draft.phone.number);
  // Completing an existing client: the phone is optional, it only fills an empty one.
  if (!phone.ok && (draft.existingContactId === undefined || draft.phone.number.trim() !== ''))
    return { ok: false, error: phone.error };
  const named =
    fields.fields['first_names'] !== undefined || fields.fields['last_name_1'] !== undefined;
  if (draft.existingContactId === undefined && !named)
    return { ok: false, error: 'Escribe el nombre del cliente.' };
  return { ok: true, fields: phone.ok ? { ...fields.fields, phone: phone.e164 } : fields.fields };
}

type DraftPolicy = NewClientDraft['policies'][number];
type Entry =
  | { ok: true; policy: Record<string, Json>; car: Record<string, Json> | null }
  | { ok: false; error: string };

/** One policy of the draft and its car (only an auto policy keeps a car). */
function policyEntry(item: DraftPolicy, position: number): Entry {
  const policy = typed('policy', POLICY_FIELDS, item.fields);
  if (!policy.ok) return policy;
  if (policy.fields['insurer'] === undefined)
    return { ok: false, error: `Póliza ${String(position)}: escribe la aseguradora.` };
  const car = typed('vehicle', VEHICLE_FIELDS, item.vehicle);
  if (!car.ok) return car;
  const hasCar = policy.fields['line'] === 'autos' && Object.keys(car.fields).length > 0;
  return { ok: true, policy: policy.fields, car: hasCar ? car.fields : null };
}

/** The draft as the database call's input, or the first problem in words the agent understands. */
export function parseNewClient(draft: NewClientDraft): ParsedNewClient {
  const who = person(draft);
  if (!who.ok) return who;
  const vehicles: Json[] = [];
  const policies: Json[] = [];
  for (const [i, item] of draft.policies.entries()) {
    if (!isFilled(item.fields) && !isFilled(item.vehicle)) continue;
    const entry = policyEntry(item, i + 1);
    if (!entry.ok) return entry;
    if (entry.car !== null) vehicles.push(entry.car);
    if (vehicles.length > MAX_VEHICLES)
      return { ok: false, error: `Máximo ${String(MAX_VEHICLES)} carros por alta.` };
    policies.push(
      entry.car === null ? entry.policy : { ...entry.policy, vehicle_index: vehicles.length - 1 },
    );
  }
  const input: Record<string, Json> = { person: who.fields, vehicles, policies };
  if (draft.existingContactId !== undefined) input['existing_contact'] = draft.existingContactId;
  return { ok: true, input };
}
