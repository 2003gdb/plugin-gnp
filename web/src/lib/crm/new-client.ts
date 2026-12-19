// "+ Nuevo cliente": the draft the agent reviews and confirms, and its translation into the single
// portfolio_create_client call. Shared by the screen and the server; the server validates it again.
import { z } from 'zod';
import type { Json } from '@/types/database';
import {
  MAX_DOCUMENTS_PER_SAVE,
  sanitizeDocumentName,
  uploadedDocumentSchema,
} from './client-documents';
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
export const VEHICLE_FIELDS = [
  'vin',
  'engine_number',
  'plates',
  'model_year',
  'brand',
  'version',
  'description',
  'circulation_state',
] as const;
export const MAX_POLICIES = 5;
/** portfolio_create_client rejects more cars than this in one call. */
export const MAX_VEHICLES = 3;

const values = z.record(z.string(), z.string().max(300));
export const newClientDraftSchema = z.object({
  person: values,
  phone: z.object({ countryCode: z.string().max(5), number: z.string().max(30) }),
  policies: z
    .array(
      z.object({
        fields: values,
        vehicle: values,
        standaloneVehicle: z.boolean().optional(),
        existingVehicleId: z.uuid().optional(),
        vehicleUpdatedAt: z.string().max(64).optional(),
        existingPolicyId: z.uuid().optional(),
        policyUpdatedAt: z.string().max(64).optional(),
      }),
    )
    .max(MAX_POLICIES),
  contactUpdatedAt: z.string().max(64).optional(),
  existingContactId: z.uuid().optional(),
  documents: z.array(uploadedDocumentSchema).max(MAX_DOCUMENTS_PER_SAVE).optional(),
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
  readonly policyInsurer?: string | undefined;
}

/** The lookup arrives from the browser: the server checks its shape again before querying. */
export const existingQuerySchema = z.object({
  curp: z.string().max(18),
  rfc: z.string().max(13),
  phone: z.object({ countryCode: z.string().max(5), number: z.string().max(30) }),
  policyNumbers: z.array(z.string().max(40)).max(MAX_POLICIES),
  fullName: z.string().max(200),
});

export const intakeQuerySchema = existingQuerySchema.extend({
  policyNumbers: z.array(z.string().max(60)).max(MAX_POLICIES),
  fullName: z.string().max(240),
  policyInsurer: z.string().max(120).optional(),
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
  // The intake RPC updates only keys present in person. An explicit clear is distinct from omission.
  if (draft.existingContactId !== undefined && draft.person['gender'] !== undefined) {
    if ((draft.contactUpdatedAt ?? '') === '')
      return { ok: false, error: 'Recarga la ficha antes de cambiar el género.' };
    if (draft.person['gender'] === '') fields.fields['gender'] = null;
  }
  const phone = toE164(draft.phone.countryCode, draft.phone.number);
  // The phone is optional when reviewing an existing client.
  if (!phone.ok && (draft.existingContactId === undefined || draft.phone.number.trim() !== ''))
    return { ok: false, error: phone.error };
  const named =
    fields.fields['first_names'] !== undefined || fields.fields['last_name_1'] !== undefined;
  if (draft.existingContactId === undefined && !named)
    return { ok: false, error: 'Escribe el nombre del cliente.' };
  return { ok: true, fields: phone.ok ? { ...fields.fields, phone: phone.e164 } : fields.fields };
}

type DraftPolicy = NewClientDraft['policies'][number];
/** A vehicle may be registered before the client has an auto policy. */
function vehicleEntry(item: DraftPolicy): Typed {
  const fields = typed('vehicle', VEHICLE_FIELDS, item.vehicle);
  if (!fields.ok) return fields;
  if (item.existingVehicleId !== undefined) {
    fields.fields['existing_vehicle'] = item.existingVehicleId;
    fields.fields['expected_updated_at'] = item.vehicleUpdatedAt ?? null;
  }
  return fields;
}

interface IntakeEntries {
  vehicles: Json[];
  policies: Json[];
  targets: Record<string, Json>;
}

function appendEntry(entries: IntakeEntries, item: DraftPolicy, index: number): string | null {
  const hasPolicy = isFilled(item.fields);
  const isAuto = item.fields['line'] === 'autos';
  const keepCar = !hasPolicy || isAuto || item.standaloneVehicle === true;
  const vehicleIndex = entries.vehicles.length;
  if (keepCar) {
    const car = vehicleEntry(item);
    if (!car.ok) return car.error;
    if (Object.keys(car.fields).length > 0) {
      entries.vehicles.push(car.fields);
      if (index === 0) entries.targets['document_vehicle_index'] = vehicleIndex;
    }
  }
  if (entries.vehicles.length > MAX_VEHICLES)
    return `Máximo ${String(MAX_VEHICLES)} carros por alta.`;
  if (!hasPolicy) return null;
  const policy = policyEntry(item, index);
  if (!policy.ok) return policy.error;
  if (isAuto && vehicleIndex < entries.vehicles.length)
    policy.fields['vehicle_index'] = vehicleIndex;
  if (index === 0) entries.targets['document_policy_index'] = entries.policies.length;
  entries.policies.push(policy.fields);
  return null;
}

function policyEntry(item: DraftPolicy, index: number): Typed {
  const policy = typed('policy', POLICY_FIELDS, item.fields);
  if (!policy.ok) return policy;
  if (policy.fields['insurer'] === undefined)
    return { ok: false, error: `Póliza ${String(index + 1)}: escribe la aseguradora.` };
  if (item.existingPolicyId !== undefined) {
    policy.fields['existing_policy'] = item.existingPolicyId;
    policy.fields['expected_updated_at'] = item.policyUpdatedAt ?? null;
  }
  return policy;
}

/** The draft as the database call's input, or the first problem in words the agent understands. */
export function parseNewClient(draft: NewClientDraft): ParsedNewClient {
  const who = person(draft);
  if (!who.ok) return who;
  const entries: IntakeEntries = { vehicles: [], policies: [], targets: {} };
  for (const [index, item] of draft.policies.entries()) {
    const error = appendEntry(entries, item, index);
    if (error !== null) return { ok: false, error };
  }
  const { vehicles, policies, targets } = entries;
  const input: Record<string, Json> = { person: who.fields, vehicles, policies, ...targets };
  if (draft.existingContactId !== undefined) input['existing_contact'] = draft.existingContactId;
  if (draft.contactUpdatedAt !== undefined)
    input['expected_contact_updated_at'] = draft.contactUpdatedAt;
  if (draft.documents !== undefined && draft.documents.length > 0) {
    input['documents'] = draft.documents.map((doc) => ({
      kind: doc.kind,
      path: doc.path,
      name: sanitizeDocumentName(doc.name),
      mime: doc.mime,
      size: doc.size,
    }));
  }
  return { ok: true, input };
}
