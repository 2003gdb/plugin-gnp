'use server';

// Edits of people, cars, policies and groups from the client panel. The agent edits their own clients;
// an admin edits an agent's clients from "ver como" (agentId given). Both go through the database
// functions of migration 20261202140000, which record who made each change.
import { uuidSchema } from '@insurance-agent-platform/contracts';
import { z } from 'zod';
import { isUuid } from '@/lib/admin/admins';
import { actorFor } from '@/lib/crm/portfolio-actor';
import { fieldDef, parseFieldValue, type Entity } from '@/lib/crm/portfolio-fields';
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

/** A saved field returns the row's new updated_at, so the next edit of that row can follow it. */
export type EditResult =
  | { ok: true; updatedAt: string }
  | { ok: false; error: string; code: 'invalid' | 'conflict' | 'denied' | 'failed' };

function quoteFieldIssue(field: string, value: Json): string | null {
  if (field === 'vehicle_id' && !uuidSchema.nullable().safeParse(value).success)
    return 'Elige un auto de la ficha.';
  if (field === 'status' && (value === null || value === 'ganada'))
    return 'Elige un estado válido.';
  if (
    field === 'total_premium' &&
    typeof value === 'number' &&
    (value < 0 || value > 9_999_999_999.99)
  )
    return 'Escribe una prima válida.';
  return null;
}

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
  const parsed = parseFieldValue(def, input.raw);
  if (!parsed.ok) return { ...parsed, code: 'invalid' };
  if (input.entity === 'quote') {
    const issue = quoteFieldIssue(input.field, parsed.value);
    if (issue !== null) return { ok: false, error: issue, code: 'invalid' };
  }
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
  if (error !== null) {
    logger.error('portfolio_add_failed', { kind: input.kind, code: error.code });
    return FAILED;
  }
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

export async function addQuoteAction(input: {
  contactId: string;
  agentId?: string;
}): Promise<ActionResult> {
  const who = await actorFor(input.agentId, 'write');
  if (who === null) return DENIED;
  if (!isUuid(input.contactId)) return { ok: false, error: 'Persona no válida.' };
  const { data, error } = await nullableRpc(createAdminClient(), 'quote_add', {
    p_agent: who.agent,
    p_actor: who.actor,
    p_contact: input.contactId,
    p_vehicle: null,
  });
  if (error !== null) {
    logger.error('quote_add_failed', { code: error.code });
    return FAILED;
  }
  return { ok: true, id: data };
}

export async function winQuoteAction(input: {
  quoteId: string;
  agentId?: string;
}): Promise<ActionResult> {
  const who = await actorFor(input.agentId, 'write');
  if (who === null) return DENIED;
  if (!isUuid(input.quoteId)) return { ok: false, error: 'Cotización no válida.' };
  const { data, error } = await createAdminClient().rpc('quote_win', {
    p_agent: who.agent,
    p_actor: who.actor,
    p_quote: input.quoteId,
  });
  if (error !== null) {
    logger.error('quote_win_failed', { code: error.code });
    if (error.message === 'quote needs vehicle and start date') {
      return { ok: false, error: 'Selecciona un auto y la fecha de inicio.' };
    }
    return FAILED;
  }
  return { ok: true, id: data };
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
