'use server';

// "+ Nuevo cliente": find a client who may already exist, and save the confirmed draft in one call.
// Only the fields the agent confirmed reach the server; photos and OCR text never do. Logs carry
// error codes only, never names, CURP, RFC, phones or policy numbers.
import { actorFor } from '@/lib/crm/portfolio-actor';
import { toE164 } from '@/lib/crm/document-extraction/phone';
import {
  existingQuerySchema,
  newClientDraftSchema,
  parseNewClient,
  type ExistingClient,
  type ExistingQuery,
} from '@/lib/crm/new-client';
import { createAdminClient } from '@/lib/supabase/admin';
import { logger } from '@/platform/logger';

export type { ExistingClient, ExistingQuery } from '@/lib/crm/new-client';
export type CreateClientResult = { ok: true; id: string } | { ok: false; error: string };

type Db = ReturnType<typeof createAdminClient>;
type Found = readonly { readonly id: string; readonly name: string }[];
type Lookup = PromiseLike<{ data: Found | null; error: { code: string } | null }>;

const MAX_MATCHES = 3;
const NONE: Promise<Found> = Promise.resolve([]);
// PostgREST reads * as a wildcard, so it is dropped; LIKE's own % _ \ are escaped.
const withoutStar = (text: string): string => text.replace(/\*/gu, '');
const escapeLike = (text: string): string => text.replace(/[\\%_]/gu, (c) => `\\${c}`);

/** The rows a check found; a failed check finds none and is logged by its code only. */
async function rowsOf(check: string, lookup: Lookup): Promise<Found> {
  const { data, error } = await lookup;
  if (error === null) return data ?? [];
  logger.warn('client_lookup_failed', { check, code: error.code });
  return [];
}

/** The phone as stored by the portal (E.164) and by an Excel import (10 Mexican digits). */
const phoneForms = (e164: string): string[] =>
  e164.startsWith('+52') ? [e164, e164.slice(3)] : [e164];

/** Clients holding one of these policy numbers, in one request through policy_people. */
const byPolicy = (db: Db, agent: string, numbers: readonly string[]): Lookup =>
  db
    .from('contacts')
    .select('id, name, policy_people!inner(policies!inner(policy_number))')
    .eq('agent_id', agent)
    .in('policy_people.policies.policy_number', numbers)
    .limit(MAX_MATCHES);

/** One lookup per reason, in the order the screen ranks them. */
function lookups(db: Db, agent: string, query: ExistingQuery): [string, Promise<Found>][] {
  const contacts = () => db.from('contacts').select('id, name').eq('agent_id', agent);
  const curp = query.curp.trim().toUpperCase();
  const rfc = withoutStar(query.rfc).trim().toUpperCase().slice(0, 10);
  const phone = toE164(query.phone.countryCode, query.phone.number);
  const numbers = query.policyNumbers.map((n) => n.trim()).filter((n) => n !== '');
  const name = withoutStar(query.fullName).replace(/\s+/gu, ' ').trim();
  return [
    [
      'Misma CURP',
      curp.length === 18 ? rowsOf('curp', contacts().eq('curp', curp).limit(MAX_MATCHES)) : NONE,
    ],
    [
      'Mismo RFC',
      rfc.length === 10
        ? rowsOf(
            'rfc',
            contacts()
              .ilike('rfc', `${escapeLike(rfc)}%`)
              .limit(MAX_MATCHES),
          )
        : NONE,
    ],
    [
      'Mismo teléfono',
      phone.ok
        ? rowsOf('phone', contacts().in('phone', phoneForms(phone.e164)).limit(MAX_MATCHES))
        : NONE,
    ],
    [
      'Mismo WhatsApp',
      phone.ok
        ? rowsOf('wa_id', contacts().eq('wa_id', phone.e164.slice(1)).limit(MAX_MATCHES))
        : NONE,
    ],
    ['Misma póliza', numbers.length > 0 ? rowsOf('policy', byPolicy(db, agent, numbers)) : NONE],
    [
      'Mismo nombre',
      name.split(' ').length >= 2
        ? rowsOf('name', contacts().ilike('name', escapeLike(name)).limit(MAX_MATCHES))
        : NONE,
    ],
  ];
}

/** Clients of this agent who look like the one being added: same CURP, RFC, phone, policy or name. */
export async function findExistingClientsAction(
  query: ExistingQuery,
  agentId?: string,
): Promise<ExistingClient[]> {
  // Matching is a preflight for the intake flow and uses the same access as saving it.
  const who = await actorFor(agentId, 'write');
  if (who === null) return [];
  const shape = existingQuerySchema.safeParse(query);
  if (!shape.success) return [];
  const seen = new Map<string, ExistingClient>();
  for (const [reason, found] of lookups(createAdminClient(), who.agent, shape.data))
    for (const { id, name } of await found) if (!seen.has(id)) seen.set(id, { id, name, reason });
  return [...seen.values()].slice(0, MAX_MATCHES);
}

// Codes portfolio_create_client raises (migration 20261208120000); parseNewClient catches each case
// first, so these only show when the screen and the database disagree.
const SAVE_ERRORS: Readonly<Partial<Record<string, string>>> = {
  // Check constraint, e.g. the CURP format.
  '23514': 'Revisa los datos marcados.',
  // Too many cars or policies, or a missing phone, name, insurer or car.
  '22023': 'Revisa los datos: falta un dato obligatorio o hay demasiados carros o pólizas.',
  // "contact not found": the existing client is not this agent's (or no longer exists).
  P0001: 'Ese cliente ya no está en tu lista. Búscalo de nuevo.',
};

/** Saves the confirmed draft: a new client, or the empty fields of an existing one, plus policies. */
export async function createClientAction(
  draft: unknown,
  agentId?: string,
): Promise<CreateClientResult> {
  const who = await actorFor(agentId, 'write');
  if (who === null) return { ok: false, error: 'No tienes permiso para agregar clientes.' };
  const shape = newClientDraftSchema.safeParse(draft);
  if (!shape.success) return { ok: false, error: 'Datos no válidos.' };
  const parsed = parseNewClient(shape.data);
  if (!parsed.ok) return parsed;
  const { data, error } = await createAdminClient().rpc('portfolio_create_client', {
    p_agent: who.agent,
    p_actor: who.actor,
    p_input: parsed.input,
  });
  if (error !== null) {
    logger.error('client_create_failed', { code: error.code });
    return { ok: false, error: SAVE_ERRORS[error.code] ?? 'No se pudo guardar. Intenta de nuevo.' };
  }
  logger.info('client_created', {
    agent: who.agent,
    actor: who.actor,
    completed: shape.data.existingContactId !== undefined,
  });
  return { ok: true, id: data };
}
