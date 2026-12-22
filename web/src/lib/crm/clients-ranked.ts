// Fuzzy search of the clients list (owner, 2026-12-14): the agent's clients ranked by how close their
// name, WhatsApp id or RFC is to the search, a typo or two allowed. One light read of the agent's
// search texts, like the Pólizas tab reads all its policies; the ranking itself is `fuzzy.ts`.
import type { SupabaseClient } from '@supabase/supabase-js';
import { logger } from '@/platform/logger';
import type { Database } from '@/types/database';
import { normalizeSearch, rankMatches } from './fuzzy';

/** PostgREST returns at most this many rows per request. */
const SCAN_BATCH = 1000;
/** Ids sent per read: the filters of the list apply on top, so a chunk may hold fewer rows. */
const CHUNK = 100;

export interface ContactSearchCandidate {
  readonly id: string;
  readonly name: string;
  readonly search_text: string | null;
  readonly phone: string | null;
  readonly rfc: string | null;
}

export interface MatchedContact {
  readonly id: string;
  readonly name: string;
  readonly phone: string | null;
  readonly rfc: string | null;
}

export function rankContactCandidates(
  candidates: readonly ContactSearchCandidate[],
  query: string,
  limit = 10,
): MatchedContact[] {
  if (normalizeSearch(query).length < 2) return [];
  return rankMatches(candidates, query, (row) =>
    [row.name, row.search_text ?? '', row.phone ?? '', row.rfc ?? ''].join(' '),
  )
    .slice(0, limit)
    .map(({ item }) => ({
      id: item.id,
      name: item.name,
      phone: item.phone,
      rfc: item.rfc,
    }));
}

/** Fuzzy search across all contacts of an agent (name, phone, RFC), accent-insensitive and ranked. */
export async function searchAgentContacts(
  db: SupabaseClient<Database>,
  agentId: string,
  { query, limit = 10 }: { readonly query: string; readonly limit?: number },
): Promise<MatchedContact[]> {
  if (normalizeSearch(query).length < 2) return [];
  const all: ContactSearchCandidate[] = [];
  for (let from = 0; ; from += SCAN_BATCH) {
    const { data, error } = await db
      .from('contacts')
      .select('id, name, search_text, phone, rfc')
      .eq('agent_id', agentId)
      .order('name')
      .order('id')
      .range(from, from + SCAN_BATCH - 1);
    if (error !== null) {
      logger.error('clients_search_failed', { code: error.code });
      throw new Error('No se pudieron buscar los clientes.');
    }
    all.push(...data);
    if (data.length < SCAN_BATCH) break;
  }
  return rankContactCandidates(all, query, limit);
}

interface SearchText {
  readonly id: string;
  readonly text: string;
}

async function scanSearchTexts(
  db: SupabaseClient<Database>,
  agentId: string,
): Promise<SearchText[]> {
  const all: SearchText[] = [];
  for (let from = 0; ; from += SCAN_BATCH) {
    const { data, error } = await db
      .from('contacts')
      .select('id, search_text')
      .eq('agent_id', agentId)
      .eq('direct_contact', true)
      .order('id')
      .range(from, from + SCAN_BATCH - 1);
    if (error !== null) {
      logger.error('clients_search_failed', { code: error.code });
      throw new Error('No se pudieron cargar los clientes.');
    }
    all.push(...data.map((r) => ({ id: r.id, text: r.search_text ?? '' })));
    if (data.length < SCAN_BATCH) return all;
  }
}

/**
 * Client ids for a search, the closest first. `exact` are clients found by serie, placas or póliza:
 * as exact as a match gets, so they go first.
 */
export async function rankedClientIds(
  db: SupabaseClient<Database>,
  agentId: string,
  { q, exact }: { readonly q: string; readonly exact: readonly string[] },
): Promise<string[]> {
  const ranked = rankMatches(await scanSearchTexts(db, agentId), q, (r) => r.text);
  const first = new Set(exact);
  return [...first, ...ranked.map((r) => r.item.id).filter((id) => !first.has(id))];
}

/**
 * The rows of ranked ids, in rank order, reading a chunk of ids at a time until `need` rows are
 * kept: the list's filters drop some, so a page may take several chunks.
 */
export async function collectRanked<T extends { readonly id: string }>(
  ids: readonly string[],
  need: number,
  load: (chunk: string[]) => Promise<T[]>,
): Promise<T[]> {
  const kept: T[] = [];
  for (let from = 0; from < ids.length && kept.length < need; from += CHUNK) {
    const chunk = ids.slice(from, from + CHUNK);
    const place = new Map(chunk.map((id, at) => [id, at]));
    const rows = await load(chunk);
    kept.push(...rows.sort((a, b) => (place.get(a.id) ?? 0) - (place.get(b.id) ?? 0)));
  }
  return kept;
}
