'use server';

// Perfil: suggestions that make capture fast (likely relatives already in César's portfolio, and the
// businesses and jobs he already wrote) and linking or ruling out a suggested relative.
import { isUuid } from '@/lib/admin/admins';
import { actorFor } from '@/lib/crm/portfolio-actor';
import { createAdminClient } from '@/lib/supabase/admin';
import { logger } from '@/platform/logger';
import type { ActionResult } from './portfolio-actions';

export interface Suggestion {
  readonly id: string;
  readonly name: string;
  readonly reason: string;
}
interface Agent {
  agentId?: string;
}

const COLUMNS = 'id, name, phone, wa_id, street, postal_code, last_name_1, group_main_id';
const clean = (v: string): string => v.replace(/["(),]/gu, '').trim();
const last10 = (v: string | null): string | null => {
  const digits = (v ?? '').replace(/\D/gu, '');
  return digits.length >= 10 ? digits.slice(-10) : null;
};

type Db = ReturnType<typeof createAdminClient>;

async function personAndMain(db: Db, agent: string, contactId: string) {
  const read = (id: string) =>
    db.from('contacts').select(COLUMNS).eq('agent_id', agent).eq('id', id).maybeSingle();
  const person = (await read(contactId)).data;
  if (person === null) return null;
  if (person.group_main_id === null) return person;
  return (await read(person.group_main_id)).data ?? person;
}

type Main = NonNullable<Awaited<ReturnType<typeof personAndMain>>>;

/** One query per reason; a reason without the data it needs is left out. */
function suggestionQueries(db: Db, agent: string, main: Main) {
  const base = () =>
    db
      .from('contacts')
      .select('id, name')
      .eq('agent_id', agent)
      .eq('direct_contact', true)
      .limit(8);
  const phone = last10(main.phone) ?? last10(main.wa_id);
  const { street, postal_code: cp, last_name_1: surname } = main;
  const tries: [string, ReturnType<typeof base>][] = [];
  if (phone !== null)
    tries.push(['mismo teléfono', base().or(`phone.like.*${phone},wa_id.like.*${phone}`)]);
  if (street !== null && cp !== null)
    tries.push(['mismo domicilio', base().eq('street', street).eq('postal_code', cp)]);
  if (surname !== null && cp !== null)
    tries.push([
      'mismo apellido',
      base()
        .eq('postal_code', cp)
        .or(`last_name_1.eq."${clean(surname)}",last_name_2.eq."${clean(surname)}"`),
    ]);
  return tries;
}

async function collect(
  tries: ReturnType<typeof suggestionQueries>,
  skip: Set<string>,
): Promise<Suggestion[]> {
  const found: Suggestion[] = [];
  for (const [reason, query] of tries) {
    const { data, error } = await query;
    if (error !== null) logger.error('family_suggestions_failed', { reason, code: error.code });
    for (const c of data ?? []) {
      if (skip.has(c.id)) continue;
      skip.add(c.id);
      found.push({ id: c.id, name: c.name, reason });
    }
  }
  return found.slice(0, 5);
}

/** Clients that look like relatives of the group's main person: same phone, address or surname. */
export async function familySuggestionsAction(
  input: { contactId: string } & Agent,
): Promise<Suggestion[]> {
  const who = await actorFor(input.agentId, 'read');
  if (who === null || !isUuid(input.contactId)) return [];
  const db = createAdminClient();
  const main = await personAndMain(db, who.agent, input.contactId);
  if (main === null) return [];
  const [group, refused] = await Promise.all([
    db.from('contacts').select('id').eq('agent_id', who.agent).eq('group_main_id', main.id),
    db.from('not_family').select('other_id').eq('agent_id', who.agent).eq('contact_id', main.id),
  ]);
  const skip = new Set([
    main.id,
    ...(group.data ?? []).map((r) => r.id),
    ...(refused.data ?? []).map((r) => r.other_id),
  ]);
  return collect(suggestionQueries(db, who.agent, main), skip);
}

/** César answered "No": this client is not family of the group and is not suggested again. */
export async function dismissFamilyAction(
  input: { contactId: string; otherId: string } & Agent,
): Promise<ActionResult> {
  const who = await actorFor(input.agentId, 'write');
  if (who === null || !isUuid(input.contactId) || !isUuid(input.otherId))
    return { ok: false, error: 'No se pudo guardar.' };
  const db = createAdminClient();
  const main = await personAndMain(db, who.agent, input.contactId);
  if (main === null) return { ok: false, error: 'No se pudo guardar.' };
  const { error } = await db
    .from('not_family')
    .upsert(
      { agent_id: who.agent, contact_id: main.id, other_id: input.otherId },
      { ignoreDuplicates: true },
    );
  if (error !== null) {
    logger.error('not_family_failed', { code: error.code });
    return { ok: false, error: 'No se pudo guardar.' };
  }
  return { ok: true };
}

/** The businesses and jobs César already wrote, most used first, to suggest while typing. */
export async function profileSuggestionsAction(
  input: Agent,
): Promise<{ business: string[]; occupation: string[] }> {
  const who = await actorFor(input.agentId, 'read');
  if (who === null) return { business: [], occupation: [] };
  const { data, error } = await createAdminClient()
    .from('contacts')
    .select('business, occupation')
    .eq('agent_id', who.agent)
    .or('business.not.is.null,occupation.not.is.null')
    .limit(2000);
  if (error !== null) return { business: [], occupation: [] };
  const top = (values: (string | null)[]): string[] => {
    const counts = new Map<string, number>();
    for (const v of values)
      if (v !== null && v.trim() !== '') counts.set(v, (counts.get(v) ?? 0) + 1);
    return [...counts]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 30)
      .map(([v]) => v);
  };
  return {
    business: top(data.map((r) => r.business)),
    occupation: top(data.map((r) => r.occupation)),
  };
}

const RELATIONSHIPS = new Set(['pareja', 'hijo', 'otro']);
const FAILED: ActionResult = { ok: false, error: 'No se pudo guardar.' };

/** A suggested or searched client joins the group as esposa(o), hijo(a) or otro. Nothing is created. */
export async function linkFamilyAction(
  input: { contactId: string; otherId: string; relationship: string } & Agent,
): Promise<ActionResult> {
  const who = await actorFor(input.agentId, 'write');
  const valid =
    isUuid(input.contactId) && isUuid(input.otherId) && RELATIONSHIPS.has(input.relationship);
  if (who === null || !valid) return FAILED;
  const db = createAdminClient();
  const main = await personAndMain(db, who.agent, input.contactId);
  if (main === null || main.id === input.otherId) return FAILED;
  const grouped = await db.rpc('set_group', {
    p_agent: who.agent,
    p_actor: who.actor,
    p_op: 'add',
    p_contact: input.otherId,
    p_main: main.id,
  });
  if (grouped.error !== null) {
    logger.error('family_link_failed', { code: grouped.error.code });
    return grouped.error.message.includes('main person')
      ? { ok: false, error: 'Esa persona ya encabeza otro grupo.' }
      : FAILED;
  }
  return setRelationship(db, who, input);
}

async function setRelationship(
  db: Db,
  who: { agent: string; actor: string },
  input: { otherId: string; relationship: string },
): Promise<ActionResult> {
  const other = await db
    .from('contacts')
    .select('updated_at')
    .eq('agent_id', who.agent)
    .eq('id', input.otherId)
    .maybeSingle();
  if (other.data === null) return FAILED;
  const { error } = await db.rpc('edit_portfolio_field', {
    p_agent: who.agent,
    p_actor: who.actor,
    p_entity: 'contact',
    p_id: input.otherId,
    p_field: 'relationship',
    p_value: input.relationship,
    p_expected: other.data.updated_at,
  });
  if (error !== null) logger.error('family_relationship_failed', { code: error.code });
  return error === null ? { ok: true } : FAILED;
}
