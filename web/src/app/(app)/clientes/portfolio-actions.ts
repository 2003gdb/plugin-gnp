'use server';

// Edits of people, cars, policies and groups from the client panel. The agent edits their own clients;
// an admin edits an agent's clients from "ver como" (agentId given). Both go through the database
// functions of migration 20261202140000, which record who made each change.
import { currentAdmin, isUuid } from '@/lib/admin/admins';
import { readAgendaSession } from '@/lib/crm/agenda-session';
import { fieldDef, parseFieldValue, type Entity } from '@/lib/crm/portfolio-fields';
import { createAdminClient } from '@/lib/supabase/admin';
import { logger } from '@/platform/logger';
import type { Json } from '@/types/database';

export type ActionResult = { ok: true; id?: string } | { ok: false; error: string };

const DENIED: ActionResult = { ok: false, error: 'No tienes permiso para cambiar este cliente.' };
const FAILED_TEXT = 'No se pudo guardar. Intenta de nuevo.';
const FAILED: ActionResult = { ok: false, error: FAILED_TEXT };

/** Who acts and for which agent: the signed-in agent, or an admin acting for agentId. */
async function actorFor(
  agentId: string | undefined,
): Promise<{ agent: string; actor: string } | null> {
  if (agentId === undefined) {
    const session = await readAgendaSession();
    return session.ok ? { agent: session.value.agentId, actor: session.value.agentId } : null;
  }
  if (!isUuid(agentId)) return null;
  const admin = await currentAdmin();
  return admin === null ? null : { agent: agentId, actor: admin.id };
}

/** A saved field returns the row's new updated_at, so the next edit of that row can follow it. */
export type EditResult =
  | { ok: true; updatedAt: string }
  | { ok: false; error: string; code: 'invalid' | 'conflict' | 'denied' | 'failed' };

export async function editFieldAction(input: {
  entity: Entity;
  id: string;
  field: string;
  raw: string;
  expectedUpdatedAt: string;
  agentId?: string;
}): Promise<EditResult> {
  const who = await actorFor(input.agentId);
  if (who === null)
    return { ok: false, error: 'No tienes permiso para cambiar este cliente.', code: 'denied' };
  const def = fieldDef(input.entity, input.field);
  if (def === undefined || !isUuid(input.id))
    return { ok: false, error: 'Campo no válido.', code: 'invalid' };
  const parsed = parseFieldValue(def, input.raw);
  if (!parsed.ok) return { ...parsed, code: 'invalid' };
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
  if (data === null)
    return {
      ok: false,
      error: 'Este dato cambió mientras lo veías. Recarga la ficha.',
      code: 'conflict',
    };
  logger.info('portfolio_edited', {
    agent: who.agent,
    actor: who.actor,
    entity: input.entity,
    field: input.field,
  });
  return { ok: true, updatedAt: data };
}

export async function groupAction(input: {
  op: 'add' | 'remove' | 'make_main';
  contactId: string;
  mainId?: string;
  agentId?: string;
}): Promise<ActionResult> {
  const who = await actorFor(input.agentId);
  if (who === null) return DENIED;
  if (!isUuid(input.contactId) || (input.mainId !== undefined && !isUuid(input.mainId)))
    return { ok: false, error: 'Persona no válida.' };
  const { error } = await createAdminClient().rpc('set_group', {
    p_agent: who.agent,
    p_actor: who.actor,
    p_op: input.op,
    p_contact: input.contactId,
    ...(input.mainId === undefined ? {} : { p_main: input.mainId }),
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
  vehicleId?: string;
  agentId?: string;
}): Promise<ActionResult> {
  const who = await actorFor(input.agentId);
  if (who === null) return DENIED;
  if (!isUuid(input.contactId) || (input.vehicleId !== undefined && !isUuid(input.vehicleId)))
    return { ok: false, error: 'Datos no válidos.' };
  const parsed = recordFields(input.kind, input.fields);
  if (!parsed.ok) return parsed;
  const { data, error } = await createAdminClient().rpc('portfolio_add', {
    p_agent: who.agent,
    p_actor: who.actor,
    p_kind: input.kind,
    p_fields: parsed.fields,
    p_contact: input.contactId,
    ...(input.vehicleId === undefined ? {} : { p_vehicle: input.vehicleId }),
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
  const who = await actorFor(input.agentId);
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

export interface GnpSettingsInput {
  business_name: string;
  payment_channel: string;
  discounts: string;
  special_authorization: boolean;
  agent_cua: string;
  agent_contract: string;
  agent_folio: string;
  agent_da: string;
  distribution_pct: string;
  commission_cession_pct: string;
}

const pct = (v: string): number | null => {
  const n = Number(v.trim());
  return v.trim() === '' || !Number.isFinite(n) || n < 0 || n > 100 ? null : n;
};
const txt = (v: string, max: number): string | null =>
  v.trim() === '' ? null : v.trim().slice(0, max);

export async function saveGnpSettingsAction(
  input: GnpSettingsInput & { agentId?: string },
): Promise<ActionResult> {
  const who = await actorFor(input.agentId);
  if (who === null) return DENIED;
  const { error } = await createAdminClient()
    .from('agent_gnp_settings')
    .upsert({
      agent_id: who.agent,
      business_name: txt(input.business_name, 120),
      payment_channel: txt(input.payment_channel, 60) ?? 'Intermediario',
      discounts: input.discounts
        .split(',')
        .map((d) => d.trim())
        .filter((d) => d !== ''),
      special_authorization: input.special_authorization,
      agent_cua: txt(input.agent_cua, 20),
      agent_contract: txt(input.agent_contract, 20),
      agent_folio: txt(input.agent_folio, 40),
      agent_da: txt(input.agent_da, 20),
      distribution_pct: pct(input.distribution_pct),
      commission_cession_pct: pct(input.commission_cession_pct),
    });
  if (error !== null) {
    logger.error('gnp_settings_save_failed', { code: error.code });
    return FAILED;
  }
  logger.info('gnp_settings_saved', { agent: who.agent, actor: who.actor });
  return { ok: true };
}
