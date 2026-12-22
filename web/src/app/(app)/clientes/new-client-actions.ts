'use server';

// "+ Nuevo cliente" and existing-client document uploads: find a matching client, prepare signed
// private uploads for the originals at confirmation, and save everything in one transaction.
// OCR text never leaves the browser; logs carry error codes only, never PII or filenames.
import { z } from 'zod';
import {
  CLIENT_DOCUMENTS_BUCKET,
  documentUploadRequestSchema,
  isValidDocumentStoragePath,
  MAX_DOCUMENTS_PER_SAVE,
  MIME_TO_EXT,
  type PreparedDocumentUpload,
} from '@/lib/crm/client-documents';
import { insurerKey } from '@/lib/crm/carrier-keys';
import { searchAgentContacts } from '@/lib/crm/clients-ranked';
import { normalizeSearch } from '@/lib/crm/fuzzy';
import { actorFor } from '@/lib/crm/portfolio-actor';
import { toE164 } from '@/lib/crm/document-extraction/phone';
import {
  existingQuerySchema,
  intakeQuerySchema,
  newClientDraftSchema,
  parseNewClient,
  type ExistingClient,
  type ExistingQuery,
} from '@/lib/crm/new-client';
import { createAdminClient } from '@/lib/supabase/admin';
import { logger } from '@/platform/logger';

export type { ExistingClient, ExistingQuery } from '@/lib/crm/new-client';
export type CreateClientResult =
  { ok: true; id: string } | { ok: false; error: string; retryUpload?: boolean };
export type PrepareUploadsResult =
  { ok: true; uploads: PreparedDocumentUpload[] } | { ok: false; error: string };

type Db = ReturnType<typeof createAdminClient>;
type Found = readonly { readonly id: string; readonly name: string }[];
type Lookup = PromiseLike<{ data: Found | null; error: { code: string } | null }>;

const MAX_MATCHES = 3;
const NONE: Promise<Found> = Promise.resolve([]);
// PostgREST reads * as a wildcard, so it is dropped; LIKE's own % _ \ are escaped.
const withoutStar = (text: string): string => text.replace(/\*/gu, '');
const escapeLike = (text: string): string => text.replace(/[\\%_]/gu, (c) => `\\${c}`);

/** The rows a check found; a failed check finds none and is logged by its code only. */
async function rowsOf(check: string, lookup: Lookup, onFailure?: () => void): Promise<Found> {
  const { data, error } = await lookup;
  if (error === null) return data ?? [];
  onFailure?.();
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
function lookups(
  db: Db,
  agent: string,
  { query, onFailure }: { query: ExistingQuery; onFailure?: () => void },
): [string, Promise<Found>][] {
  const checked = (check: string, lookup: Lookup) => rowsOf(check, lookup, onFailure);
  const contacts = () => db.from('contacts').select('id, name').eq('agent_id', agent);
  const curp = query.curp.trim().toUpperCase();
  const fullRfc = withoutStar(query.rfc).trim().toUpperCase();
  const rfc = fullRfc.slice(0, 10);
  const exactRfc = onFailure !== undefined && fullRfc.length >= 12;
  const phone = toE164(query.phone.countryCode, query.phone.number);
  const numbers = query.policyNumbers.map((n) => n.trim()).filter((n) => n !== '');
  const name = withoutStar(query.fullName).replace(/\s+/gu, ' ').trim();
  return [
    [
      'Misma CURP',
      curp.length === 18 ? checked('curp', contacts().eq('curp', curp).limit(MAX_MATCHES)) : NONE,
    ],
    [
      'Mismo RFC',
      rfc.length === 10
        ? checked(
            'rfc',
            contacts()
              .ilike('rfc', exactRfc ? escapeLike(fullRfc) : `${escapeLike(rfc)}%`)
              .limit(MAX_MATCHES),
          )
        : NONE,
    ],
    [
      'Mismo teléfono',
      phone.ok
        ? checked('phone', contacts().in('phone', phoneForms(phone.e164)).limit(MAX_MATCHES))
        : NONE,
    ],
    [
      'Mismo WhatsApp',
      phone.ok
        ? checked('wa_id', contacts().eq('wa_id', phone.e164.slice(1)).limit(MAX_MATCHES))
        : NONE,
    ],
    [
      'Misma póliza',
      numbers.length === 0
        ? NONE
        : onFailure === undefined
          ? checked('policy', byPolicy(db, agent, numbers))
          : intakePolicyMatches(db, agent, { numbers, insurer: query.policyInsurer, onFailure }),
    ],
    [
      'Mismo nombre',
      onFailure !== undefined
        ? intakeNameMatches(db, agent, { name, onFailure })
        : name.split(' ').length >= 2
          ? checked('name', contacts().ilike('name', escapeLike(name)).limit(MAX_MATCHES))
          : NONE,
    ],
  ];
}

/** Compare full names even if the insurer prints surnames first or drops accents. */
async function intakeNameMatches(
  db: Db,
  agent: string,
  { name, onFailure }: { name: string; onFailure: () => void },
): Promise<Found> {
  const words = normalizeSearch(name).split(' ').filter(Boolean);
  if (words.length < 2) return [];
  let lookup = db.from('contacts').select('id, name').eq('agent_id', agent);
  for (const word of words) lookup = lookup.ilike('search_text', `%${escapeLike(word)}%`);
  const key = words.sort().join(' ');
  const found = await rowsOf('name', lookup.limit(50), onFailure);
  return found
    .filter((row) => normalizeSearch(row.name).split(' ').sort().join(' ') === key)
    .slice(0, MAX_MATCHES);
}

/** An existing policy is evidence for its policyholder. Other insured people are separate. */
async function intakePolicyMatches(
  db: Db,
  agent: string,
  {
    numbers,
    insurer,
    onFailure,
  }: { numbers: readonly string[]; insurer: string | undefined; onFailure: () => void },
): Promise<Found> {
  const { data, error } = await db
    .from('contacts')
    .select('id, name, policy_people!inner(policies!inner(insurer))')
    .eq('agent_id', agent)
    .eq('policy_people.role', 'contratante')
    .in('policy_people.policies.policy_number', numbers)
    .limit(50);
  if (error !== null) {
    onFailure();
    logger.warn('client_lookup_failed', { check: 'policy', code: error.code });
    return [];
  }
  const key = insurerKey(insurer);
  return data
    .filter(
      (row) =>
        key === '' || row.policy_people.some((entry) => insurerKey(entry.policies.insurer) === key),
    )
    .slice(0, MAX_MATCHES);
}

async function collectMatches(checks: [string, Promise<Found>][]): Promise<ExistingClient[]> {
  const rows = await Promise.all(
    checks.map(async ([reason, found]) => ({ reason, found: await found })),
  );
  const seen = new Map<string, ExistingClient>();
  for (const { reason, found } of rows)
    for (const { id, name } of found) if (!seen.has(id)) seen.set(id, { id, name, reason });
  return [...seen.values()].slice(0, MAX_MATCHES);
}

export async function findIntakeClientsAction(
  query: ExistingQuery,
  agentId?: string,
): Promise<{ clients: ExistingClient[]; incomplete: boolean }> {
  const who = await actorFor(agentId, 'write');
  const shape = intakeQuerySchema.safeParse(query);
  if (who === null || !shape.success) return { clients: [], incomplete: true };
  let incomplete = false;
  const matches = lookups(createAdminClient(), who.agent, {
    query: shape.data,
    onFailure: () => {
      incomplete = true;
    },
  });
  const clients = await collectMatches(matches);
  return { clients, incomplete };
}

export type SearchIntakeClientsResult =
  | { readonly ok: true; readonly clients: ExistingClient[] }
  | { readonly ok: false };

const searchQuerySchema = z.string().max(120);

/** Fuzzy search for relating an uploaded policy to an existing client (name, phone or RFC). */
export async function searchIntakeClientsAction(input: {
  q: string;
  agentId?: string;
}): Promise<SearchIntakeClientsResult> {
  const who = await actorFor(input.agentId, 'write');
  const parsed = searchQuerySchema.safeParse(input.q);
  if (who === null || !parsed.success) return { ok: false };
  try {
    const matches = await searchAgentContacts(createAdminClient(), who.agent, {
      query: parsed.data,
      limit: 10,
    });
    return {
      ok: true,
      clients: matches.map((client) => ({
        id: client.id,
        name: client.name,
        reason: [client.rfc, client.phone].filter(Boolean).join(' · '),
      })),
    };
  } catch {
    return { ok: false };
  }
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
  return collectMatches(lookups(createAdminClient(), who.agent, { query: shape.data }));
}

// Codes portfolio_create_client raises; parseNewClient catches client errors first, so these only
// show when the screen and the database disagree or someone edited the card concurrently.
const SAVE_ERRORS: Readonly<Partial<Record<string, string>>> = {
  // Check constraint, e.g. the CURP format.
  '23514': 'Revisa los datos marcados.',
  // Too many cars, policies or documents, or a missing phone, name, insurer or car.
  '22023': 'Revisa los datos: falta un dato obligatorio o se excedió el límite permitido.',
  CD404: 'Algún archivo no se cargó correctamente. Vuelve a confirmar para subirlo de nuevo.',
  CD409: 'Esta confirmación ya se guardó. Abre la ficha para hacer otros cambios.',
  // Optimistic lock: contact, car or policy changed between review and confirm.
  '40001': 'Los datos cambiaron mientras revisabas. Cierra y vuelve a abrir la ficha.',
  // "contact not found": the existing client is not this agent's (or no longer exists).
  P0001: 'Ese cliente ya no está en tu lista. Búscalo de nuevo.',
  // Referenced vehicle or policy no longer exists on this client.
  P0002: 'Un auto o póliza de la ficha cambió. Cierra y vuelve a intentarlo.',
  // Unique index, e.g. a policy number this agent already has with that insurer.
  '23505': 'Ya tienes una póliza con ese número en esa aseguradora. Búscala en tu lista.',
};

function saveFailure(code: string): CreateClientResult {
  return {
    ok: false,
    error: SAVE_ERRORS[code] ?? 'No se pudo guardar. Intenta de nuevo.',
    ...(code === 'CD404' ? { retryUpload: true } : {}),
  };
}

const prepareUploadsSchema = z
  .array(documentUploadRequestSchema)
  .min(1)
  .max(MAX_DOCUMENTS_PER_SAVE);

/** Issues short-lived signed upload tokens inside the agent's private storage folder. */
export async function prepareDocumentUploadsAction(
  files: unknown,
  agentId?: string,
): Promise<PrepareUploadsResult> {
  const who = await actorFor(agentId, 'write');
  if (who === null) return { ok: false, error: 'No tienes permiso para subir documentos.' };
  const shape = prepareUploadsSchema.safeParse(files);
  if (!shape.success) return { ok: false, error: 'Alguno de los archivos no es válido.' };
  const db = createAdminClient();
  await removeStoragePaths(db, who.agent, []);
  const bucket = db.storage.from(CLIENT_DOCUMENTS_BUCKET);
  const uploads: PreparedDocumentUpload[] = [];
  for (const file of shape.data) {
    const path = `${who.agent}/${crypto.randomUUID()}.${MIME_TO_EXT[file.mime]}`;
    const { data, error } = await bucket.createSignedUploadUrl(path);
    if (error !== null) {
      logger.error('document_upload_sign_failed', { status: error.message });
      return { ok: false, error: 'No se pudo preparar la subida de documentos. Intenta de nuevo.' };
    }
    uploads.push({ path: data.path, token: data.token });
  }
  return { ok: true, uploads };
}

async function removeStoragePaths(
  db: Db,
  agentId: string,
  paths: readonly string[],
): Promise<void> {
  const own = paths.filter((path) => isValidDocumentStoragePath(path, agentId));
  if (paths.length > 0 && own.length === 0) return;
  const claimed = await db.rpc('claim_discarded_client_uploads', {
    p_agent: agentId,
    p_paths: own,
  });
  if (claimed.error !== null) {
    logger.warn('document_cleanup_failed', { code: claimed.error.code });
    return;
  }
  if (claimed.data.length === 0) return;
  const { error } = await db.storage.from(CLIENT_DOCUMENTS_BUCKET).remove(claimed.data);
  if (error !== null) logger.warn('document_cleanup_failed', { count: claimed.data.length });
}

/** Removes partially uploaded originals if the browser aborted before confirming. */
export async function cleanupUploadedDocumentsAction(
  paths: unknown,
  agentId?: string,
): Promise<void> {
  const who = await actorFor(agentId, 'write');
  if (who === null) return;
  const parsed = z.array(z.string().max(120)).max(MAX_DOCUMENTS_PER_SAVE).safeParse(paths);
  if (!parsed.success || parsed.data.length === 0) return;
  await removeStoragePaths(createAdminClient(), who.agent, parsed.data);
}

/** Saves the confirmed draft: new or updated client, cars, policies and private original documents. */
export async function createClientAction(
  draft: unknown,
  agentId?: string,
  requestId?: string,
): Promise<CreateClientResult> {
  const who = await actorFor(agentId, 'write');
  if (who === null) return { ok: false, error: 'No tienes permiso para agregar clientes.' };
  const shape = newClientDraftSchema.safeParse(draft);
  if (!shape.success) return { ok: false, error: 'Datos no válidos.' };
  const parsed = parseNewClient(shape.data);
  if (!parsed.ok) return parsed;
  const db = createAdminClient();
  const docPaths = (shape.data.documents ?? []).map((doc) => doc.path);
  if (docPaths.some((path) => !isValidDocumentStoragePath(path, who.agent)))
    return { ok: false, error: 'Los documentos no corresponden a tu cuenta.' };
  if (requestId !== undefined) {
    if (!z.uuid().safeParse(requestId).success) return { ok: false, error: 'Datos no válidos.' };
    parsed.input['request_id'] = requestId;
  }
  const { data, error } = await db.rpc('portfolio_create_client', {
    p_agent: who.agent,
    p_actor: who.actor,
    p_input: parsed.input,
  });
  if (error !== null) {
    logger.error('client_create_failed', { code: error.code });
    return saveFailure(error.code);
  }
  logger.info('client_created', {
    agent: who.agent,
    actor: who.actor,
    completed: shape.data.existingContactId !== undefined,
    documents: docPaths.length,
  });
  return { ok: true, id: data };
}
