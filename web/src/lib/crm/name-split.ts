// Splits a full name (given names first) into nombre(s) / paterno / materno when it is clear.
// Mirror of public.split_contact_name (migration 20261219140000); name-split-cases.json keeps both equal.
import { cdmxGender } from './gender/cdmx';

export type NameParts = readonly [string, string, string];

const PARTICLES: ReadonlySet<string> = new Set(['DE', 'DEL', 'LA', 'LAS', 'LOS', 'SAN', 'SANTA']);

const key = (word: string): string =>
  word.toUpperCase().normalize('NFD').replace(/[́̀̈]/gu, '').normalize('NFC');

/** Gender of a clear given name; undefined for surnames and doubtful names. */
function givenGender(word: string): string | undefined {
  const result = cdmxGender(key(word));
  return result === 'pending' ? undefined : result;
}

const isParticle = (word: string): boolean => PARTICLES.has(key(word));

/** Where one surname starting at word i can end (exclusive): "Diaz", "de la Cruz", "Montes de Oca". */
function surnameEnds(w: readonly string[], i: number): number[] {
  let j = i;
  while (j < w.length && isParticle(w[j] ?? '')) j += 1;
  if (j >= w.length) return [];
  const ends = [j + 1];
  let p = j + 1;
  while (p < w.length && isParticle(w[p] ?? '')) p += 1;
  if (p > j + 1 && p < w.length) ends.push(p + 1);
  return ends;
}

/** "de la Luz" may belong to the given names, unless the name is of the other gender ("Ramón de la Rosa"). */
function ambiguousGroup(group: readonly string[], lead: string | undefined): boolean {
  const first = group[0] ?? '';
  if (!isParticle(first) || key(first).startsWith('SAN')) return false;
  const head = givenGender(group.at(-1) ?? '');
  return head !== undefined && !(lead !== undefined && head !== lead);
}

interface Candidate {
  readonly parts: NameParts;
  readonly two: boolean;
  readonly allNames: boolean;
  readonly givenPaterno: boolean;
  readonly ambiguous: boolean;
}

function candidates(w: readonly string[], lead: string | undefined): Candidate[] {
  const out: Candidate[] = [];
  for (let k = 1; k < w.length; k += 1) {
    const given = w.slice(0, k);
    if (isParticle(w[0] ?? '') || isParticle(w[k - 1] ?? '')) continue;
    const allNames = given.every((word) => isParticle(word) || givenGender(word) !== undefined);
    for (const e1 of surnameEnds(w, k)) {
      const paterno = w.slice(k, e1);
      if (e1 === w.length) {
        const parts = [given.join(' '), paterno.join(' '), ''] as const;
        out.push({
          parts,
          two: false,
          allNames,
          givenPaterno: false,
          ambiguous: ambiguousGroup(paterno, lead),
        });
        continue;
      }
      for (const e2 of surnameEnds(w, e1)) {
        if (e2 !== w.length) continue;
        const materno = w.slice(e1);
        out.push({
          parts: [given.join(' '), paterno.join(' '), materno.join(' ')],
          two: true,
          allNames,
          givenPaterno: paterno.length === 1 && givenGender(paterno[0] ?? '') !== undefined,
          ambiguous: ambiguousGroup(paterno, lead) || ambiguousGroup(materno, lead),
        });
      }
    }
  }
  return out;
}

function choose(all: readonly Candidate[], lead: string | undefined): Candidate | undefined {
  let pool = all.filter((c) => c.two);
  if (pool.length > 1) {
    const narrowed = pool.filter((c) => !c.givenPaterno);
    if (narrowed.length > 0) pool = narrowed;
  }
  if (pool.length > 1) {
    const narrowed = pool.filter((c) => c.allNames);
    if (narrowed.length === 1) pool = narrowed;
  }
  if (pool.length === 0) {
    pool = [...all];
    if (
      pool.length !== 1 ||
      lead === undefined ||
      givenGender(pool[0]?.parts[1] ?? '') !== undefined
    )
      return undefined;
  }
  return pool.length === 1 && pool[0]?.ambiguous === false ? pool[0] : undefined;
}

/**
 * Tries every cut, prefers two surnames, breaks ties with the CDMX given-names list, and returns null
 * when the split stays a guess ("Juan Carlos Pérez", "María de la Luz Hernández", "J Jesus Aguilar").
 */
export function splitFullName(fullName: string): NameParts | null {
  const w = fullName.trim().split(/\s+/u);
  if (fullName.trim() === '' || w.length < 2) return null;
  if (w.some((word) => !/^\p{L}{2,}$/u.test(word) || key(word) === 'Y')) return null;
  const lead = givenGender(w[0] ?? '');
  const pick = choose(candidates(w, lead), lead);
  if (pick === undefined) return null;
  // "Juan Carlos Pérez" may be a person with one surname.
  if (w.length === 3 && pick.two && givenGender(w[1] ?? '') !== undefined) return null;
  return pick.parts;
}
