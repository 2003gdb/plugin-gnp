'use server';

// Edits of people, cars, policies and groups from the client panel. The agent edits their own clients;
// an admin edits an agent's clients from "ver como" (agentId given). Both go through the database
// functions of migration 20261202140000, which record who made each change.
import { z } from 'zod';
import { isUuid } from '@/lib/admin/admins';
import { actorFor } from '@/lib/crm/portfolio-actor';
import { fieldDef, parseFieldValue, requiredError, type Entity } from '@/lib/crm/portfolio-fields';
import { createAdminClient } from '@/lib/supabase/admin';
import { nullableRpc } from '@/lib/supabase/nullable-rpc';
import { logger } from '@/platform/logger';
import type { Json } from '@/types/database';
import { preflightContactName } from '@/lib/crm/contact-name';
import { NAME_COMPONENTS_MESSAGE, NAME_REVIEW_MESSAGE } from '@/lib/crm/contact-name-policy';

export type ActionResult = { ok: true; id?: string } | { ok: false; error: string };

const DENIED: ActionResult = { ok: false, error: 'No tienes permiso para cambiar este cliente.' };
const FAILED_TEXT = 'No se pudo guardar. Intenta de nuevo.';
const FAILED: ActionResult = { ok: false, error: FAILED_TEXT };
// The unique index policies_insurer_policy_key_uidx (one policy per insurer and number).
const DUPLICATE_POLICY_TEXT = 'Ya tienes una póliza con ese número en esa aseguradora.';

function isDuplicatePolicy(error: { readonly code: string; readonly message: string }): boolean {
  return error.code === '23505' && error.message.includes('policies_insurer_policy_key_uidx');
}

function addFailure(
  error: { readonly code: string; readonly message: string },
  kind: string,
): ActionResult {
  if (isDuplicatePolicy(error)) return { ok: false, error: DUPLICATE_POLICY_TEXT };
  logger.error('portfolio_add_failed', { kind, code: error.code });
  return FAILED;
}

/** A saved field returns the row's new updated_at, so the next edit of that row can follow it. */
export type EditResult =
  | { ok: true; updatedAt: string }
  | { ok: false; error: string; code: 'invalid' | 'conflict' | 'denied' | 'failed' };

async function contactNameIssue(
  agent: string,
  input: {
    entity: Entity;
    id: string;
    field: string;
    value: Json;
    expectedUpdatedAt: string;
  },
): Promise<Extract<EditResult, { ok: false }> | undefined> {
  if (input.entity !== 'contact') return undefined;
  const check = await preflightContactName(createAdminClient(), {
    tenantId: agent,
    contactId: input.id,
    expectedUpdatedAt: input.expectedUpdatedAt,
    field: input.field,
    value: input.value,
  });
  if (check === 'allowed') return undefined;
  const issues = {
    review: { code: 'invalid', error: NAME_REVIEW_MESSAGE },
    components: { code: 'invalid', error: NAME_COMPONENTS_MESSAGE },
    conflict: { code: 'conflict', error: 'Este dato cambió. Recarga la ficha.' },
    unavailable: { code: 'failed', error: FAILED_TEXT },
  } as const;
  return { ok: false, ...issues[check] };
}

function savedEditStamp(data: unknown): EditResult {
  // pg-meta cannot describe the NULL timestamp returned when this SQL CAS finds no row.
  const stamp = z.iso.datetime({ offset: true }).nullable().safeParse(data);
  if (!stamp.success) return { ok: false, error: FAILED_TEXT, code: 'failed' };
  if (stamp.data === null)
    return {
      ok: false,
      error: 'Este dato cambió mientras lo veías. Recarga la ficha.',
      code: 'conflict',
    };
  return { ok: true, updatedAt: stamp.data };
}

export async function editFieldAction(input: {
  entity: Entity;
  id: string;
  field: string;
  raw: string;
  expectedUpdatedAt: string;
  agentId?: string;
}): Promise<EditResult> {
  const who = await actorFor(input.agentId, 'write');
  if (who === null)
    return { ok: false, error: 'No tienes permiso para cambiar este cliente.', code: 'denied' };
  const def = fieldDef(input.entity, input.field);
  if (def === undefined || !isUuid(input.id))
    return { ok: false, error: 'Campo no válido.', code: 'invalid' };
  // A not-null column would refuse the empty value with 23502: ask for one instead.
  const required = requiredError(def, input.raw);
  if (required !== undefined) return { ok: false, error: required, code: 'invalid' };
  const parsed = parseFieldValue(def, input.raw);
  if (!parsed.ok) return { ...parsed, code: 'invalid' };
  const nameIssue = await contactNameIssue(who.agent, { ...input, value: parsed.value });
  if (nameIssue !== undefined) return nameIssue;
  const { data, error } = await createAdminClient().rpc('edit_portfolio_field', {
    p_agent: who.agent,
    p_actor: who.actor,
    p_entity: input.entity,
    p_id: input.id,
    p_field: input.field,
    p_value: parsed.value,
    p_expected: input.expectedUpdatedAt,
  });
  if (error !== null) {
    if (isDuplicatePolicy(error)) return { ok: false, error: DUPLICATE_POLICY_TEXT, code: 'invalid' };
    logger.error('portfolio_edit_failed', { field: input.field, code: error.code });
    return { ok: false, error: FAILED_TEXT, code: 'failed' };
  }
  const saved = savedEditStamp(data);
  if (!saved.ok) return saved;
  logger.info('portfolio_edited', {
    agent: who.agent,
    actor: who.actor,
    entity: input.entity,
    field: input.field,
  });
  return saved;
}

export async function groupAction(input: {
  op: 'add' | 'remove' | 'make_main';
  contactId: string;
  mainId?: string;
  agentId?: string;
}): Promise<ActionResult> {
  const who = await actorFor(input.agentId, 'write');
  if (who === null) return DENIED;
  if (!isUuid(input.contactId) || (input.mainId !== undefined && !isUuid(input.mainId)))
    return { ok: false, error: 'Persona no válida.' };
  const { error } = await nullableRpc(createAdminClient(), 'set_group', {
    p_agent: who.agent,
    p_actor: who.actor,
    p_op: input.op,
    p_contact: input.contactId,
    // The database function has no defaults: "remove" and "make_main" send no main.
    p_main: input.mainId ?? null,
  });
  if (error !== null) {
    logger.error('group_change_failed', { op: input.op, code: error.code });
    return {
      ok: false,
      error: error.message.includes('main person')
        ? 'Esa persona ya encabeza un grupo.'
        : FAILED_TEXT,
    };
  }
  return { ok: true };
}

const KIND_ENTITY = { person: 'contact', vehicle: 'vehicle', policy: 'policy' } as const;
type Kind = keyof typeof KIND_ENTITY;

/** The typed fields of a new record, or the first error. A new person also takes a free name. */
function recordFields(
  kind: Kind,
  input: Record<string, string>,
): { ok: true; fields: Record<string, Json> } | { ok: false; error: string } {
  const fields: Record<string, Json> = {};
  for (const [field, raw] of Object.entries(input)) {
    if (field === 'name' && kind === 'person') {
      fields['name'] = raw.trim().slice(0, 80);
      continue;
    }
    const def = fieldDef(KIND_ENTITY[kind], field);
    if (def === undefined) return { ok: false, error: 'Campo no válido.' };
    const parsed = parseFieldValue(def, raw);
    if (!parsed.ok) return { ok: false, error: `${def.label}: ${parsed.error}` };
    fields[field] = parsed.value;
  }
  return { ok: true, fields };
}

export async function addRecordAction(input: {
  kind: Kind;
  fields: Record<string, string>;
  contactId: string;
  vehicleId?: string | null;
  agentId?: string;
}): Promise<ActionResult> {
  const who = await actorFor(input.agentId, 'write');
  if (who === null) return DENIED;
  const vehicleId =
    input.vehicleId === undefined || input.vehicleId === null || input.vehicleId === ''
      ? null
      : input.vehicleId;
  if (!isUuid(input.contactId) || (vehicleId !== null && !isUuid(vehicleId)))
    return { ok: false, error: 'Datos no válidos.' };
  const parsed = recordFields(input.kind, input.fields);
  if (!parsed.ok) return parsed;
  const { data, error } = await nullableRpc(createAdminClient(), 'portfolio_add', {
    p_agent: who.agent,
    p_actor: who.actor,
    p_kind: input.kind,
    p_fields: parsed.fields,
    p_contact: input.contactId,
    // The database function has no defaults: a person, a car, or a vehicle-free policy passes null.
    p_vehicle: vehicleId,
  });
  if (error !== null) return addFailure(error, input.kind);
  return { ok: true, id: data };
}

/** People of the agent whose name matches, to add to a group. */
export async function searchPeopleAction(input: {
  q: string;
  agentId?: string;
}): Promise<{ id: string; name: string }[]> {
  const who = await actorFor(input.agentId, 'read');
  const q = input.q.replace(/[%_,()]/gu, ' ').trim();
  if (who === null || q.length < 2) return [];
  const { data, error } = await createAdminClient()
    .from('contacts')
    .select('id, name')
    .eq('agent_id', who.agent)
    .ilike('name', `%${q}%`)
    .order('name')
    .limit(10);
  if (error !== null) return [];
  return data;
}

const namePartsSchema = z.tuple([
  z.string().trim().min(1).max(80),
  z.string().trim().max(80),
  z.string().trim().max(80),
]);

export async function confirmContactNameAction(input: {
  id: string;
  expectedUpdatedAt: string;
  parts: [string, string, string];
}): Promise<EditResult> {
  const who = await actorFor(undefined, 'write');
  if (who === null)
    return { ok: false, code: 'denied', error: 'No tienes permiso para cambiar este cliente.' };
  const parsed = namePartsSchema.safeParse(input.parts);
  if (
    !parsed.success ||
    !isUuid(input.id) ||
    !z.iso.datetime({ offset: true }).safeParse(input.expectedUpdatedAt).success
  )
    return { ok: false, code: 'invalid', error: 'Revisa los campos del nombre.' };
  const [first, paternal, maternal] = parsed.data;
  const name = parsed.data.filter(Boolean).join(' ');
  const { data, error } = await createAdminClient()
    .from('contacts')
    .update({
      name,
      first_names: first,
      last_name_1: paternal === '' ? null : paternal,
      last_name_2: maternal === '' ? null : maternal,
    })
    .eq('agent_id', who.agent)
    .eq('id', input.id)
    .eq('updated_at', input.expectedUpdatedAt)
    .or('person_type.is.null,person_type.eq.fisica')
    .is('first_names', null)
    .is('last_name_1', null)
    .is('last_name_2', null)
    .select('updated_at')
    .maybeSingle();
  if (error !== null) return { ok: false, code: 'failed', error: FAILED_TEXT };
  return savedEditStamp(data?.updated_at ?? null);
}

const mergeVehiclesRpcSchema = z.object({
  ok: z.literal(true),
  keep_id: z.string(),
  moved_policies: z.number().int().nonnegative(),
});

export type MergeVehiclesResult =
  | { readonly ok: true; readonly keepId: string; readonly movedPolicies: number }
  | { readonly ok: false; readonly error: string };

/** Merges a duplicate vehicle into `keepId`, applying chosen field overrides and moving policies. */
export async function mergeVehiclesAction(input: {
  readonly keepId: string;
  readonly dropId: string;
  readonly overrides: Record<string, string>;
  readonly agentId?: string | undefined;
}): Promise<MergeVehiclesResult> {
  const who = await actorFor(input.agentId, 'write');
  if (who === null) return { ok: false, error: 'No tienes permiso para unir estos autos.' };
  if (!isUuid(input.keepId) || !isUuid(input.dropId) || input.keepId === input.dropId) {
    return { ok: false, error: 'Selecciona dos autos distintos.' };
  }
  const parsed = recordFields('vehicle', input.overrides);
  if (!parsed.ok) return { ok: false, error: parsed.error };
  const { data, error } = await createAdminClient().rpc('merge_vehicles', {
    p_agent: who.agent,
    p_actor: who.actor,
    p_keep_id: input.keepId,
    p_drop_id: input.dropId,
    p_overrides: parsed.fields,
  });
  const outcome = mergeVehiclesRpcSchema.safeParse(data);
  if (error !== null || !outcome.success) {
    logger.error('vehicle_merge_failed', { agent: who.agent, code: error?.code });
    return { ok: false, error: 'No se pudieron unir los autos. Intenta de nuevo.' };
  }
  logger.info('vehicles_merged', {
    agent: who.agent,
    actor: who.actor,
    keepId: outcome.data.keep_id,
    movedPolicies: outcome.data.moved_policies,
  });
  return { ok: true, keepId: outcome.data.keep_id, movedPolicies: outcome.data.moved_policies };
}
