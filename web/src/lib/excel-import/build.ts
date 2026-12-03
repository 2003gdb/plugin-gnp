// Turns Excel rows into one CRM contact per person. Every cell of every row is kept: the main policy
// fills the searchable columns and each row is written whole, as text, in the contact's history.
import { K, cancelled, fullName, get, isDate, phone10, rowNotes, validRfc } from './checks.ts';
import type { Database, Json } from '../../types/database.ts';
import { normKey } from './sheet.ts';
import type { SourceRow } from './sheet.ts';

export type ContactInsert = Database['public']['Tables']['contacts']['Insert'];

// The agent's Excel has one sheet per insurer. Known sheets get the insurer's own spelling; any other
// sheet keeps its name. The migration 20261202120000_contacts_insurers backfills with the same rule.
const INSURERS: Readonly<Record<string, string>> = { GNP: 'GNP', QUALITAS: 'Quálitas' };
export const insurerOf = (sheet: string): string => INSURERS[normKey(sheet)] ?? sheet.trim();
// Code point order, the same as `collate "C"` in the backfill, so both give the same array.
const byCodePoint = (a: string, b: string): number => (a < b ? -1 : Number(a > b));

export interface ContactDraft {
  /** Stable across runs of the same file: the cells it came from. */
  readonly importKey: string;
  readonly name: string;
  readonly phone: string | null;
  readonly wa_id: string | null;
  readonly rfc: string | null;
  readonly vin: string | null;
  readonly plates: string | null;
  readonly policy_number: string | null;
  readonly policy_start_on: string | null;
  readonly coverage: string | null;
  readonly client_type: 'prospecto' | 'cliente' | 'antiguo_cliente';
  readonly lines: readonly string[];
  /** Insurers of this person's rows, for the list filter. */
  readonly insurers: readonly string[];
  readonly data: Record<string, Json>;
  readonly notes: readonly string[];
  /** Cells written into `data`, to prove nothing was dropped. */
  readonly cellCount: number;
}

const where = (r: SourceRow): string => `${r.sheet}!${String(r.row)}`;
const normRfc = (r: SourceRow): string => get(r, K.rfc).replace(/[\s-]/gu, '').toUpperCase();
const nameKey = (r: SourceRow): string => fullName(r).toUpperCase().replace(/\s+/gu, ' ');

/** Rows of the same person: same valid RFC, or same full name and phone (an RFC typed two ways). */
export function groupPeople(rows: readonly SourceRow[]): SourceRow[][] {
  const parent = rows.map((_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i] ?? i)));
  const firstBy = new Map<string, number>();
  rows.forEach((r, i) => {
    const keys: string[] = [];
    if (validRfc(normRfc(r))) keys.push(`rfc:${normRfc(r)}`);
    const tel = phone10(r);
    if (tel !== null && nameKey(r) !== '') keys.push(`name:${nameKey(r)}|${tel}`);
    for (const k of keys) {
      const j = firstBy.get(k);
      if (j === undefined) firstBy.set(k, i);
      else parent[find(i)] = find(j);
    }
  });
  const groups = new Map<number, SourceRow[]>();
  rows.forEach((r, i) => groups.set(find(i), [...(groups.get(find(i)) ?? []), r]));
  return [...groups.values()];
}

function newest(rows: readonly SourceRow[]): SourceRow | undefined {
  const withPolicy = rows.filter((r) => get(r, K.poliza) !== '');
  const pool = withPolicy.filter((r) => !cancelled(r));
  const candidates = pool.length > 0 ? pool : withPolicy.length > 0 ? withPolicy : rows;
  return [...candidates].sort((a, b) => get(b, K.inicio).localeCompare(get(a, K.inicio)))[0];
}

function clientType(rows: readonly SourceRow[], today: string): ContactDraft['client_type'] {
  const policies = rows.filter((r) => get(r, K.poliza) !== '');
  if (policies.some((r) => !cancelled(r) && isDate(get(r, K.fin)) && get(r, K.fin) >= today))
    return 'cliente';
  return policies.length > 0 ? 'antiguo_cliente' : 'prospecto';
}

const fits = (v: string, max: number): string | null => (v !== '' && v.length <= max ? v : null);

function rowText(r: SourceRow): string {
  return [
    `Origen: hoja ${r.sheet}, fila ${String(r.row)}`,
    ...r.cells.map((c) => `${c.title}: ${c.value}`),
  ].join('\n');
}

function blockTitle(r: SourceRow, i: number): string {
  const pol = get(r, K.poliza);
  return `Póliza ${String(i + 1)} · ${r.sheet}${pol === '' ? '' : ` ${pol}`} (fila ${String(r.row)})`;
}

export interface BuildInput {
  readonly batch: string;
  readonly fileSha256: string;
  readonly today: string;
}

export function draftContact(rows: readonly SourceRow[], input: BuildInput): ContactDraft {
  const main = newest(rows) ?? rows[0];
  if (main === undefined) throw new Error('empty group');
  const sorted = [...rows].sort((a, b) => get(b, K.inicio).localeCompare(get(a, K.inicio)));
  const notes = sorted.flatMap((r) => rowNotes(r).map((n) => `${where(r)}: ${n}`));
  const data: Record<string, Json> = {};
  sorted.forEach((r, i) => (data[blockTitle(r, i)] = rowText(r)));
  const cells = sorted.map(where);
  // The RFC with homoclave wins (César, 2026-12-01): the main row's if it has one, else the newest
  // row's that does; only without any does the RFC stay as written (its rows are flagged).
  const rfc = [main, ...sorted].map(normRfc).find(validRfc) ?? normRfc(main);
  const homoclaves = new Set(sorted.map(normRfc).filter(validRfc));
  if (homoclaves.size > 1)
    notes.push(`${String(homoclaves.size)} RFC con homoclave distinta: confirmar cuál es`);
  const coverage = [get(main, K.paquete), main.sheet, get(main, K.producto)].filter(
    (p) => p !== '',
  );
  data['_import'] = {
    batch: input.batch,
    file_sha256: input.fileSha256,
    cells,
    key: cells.join(','),
  };
  return {
    importKey: cells.join(','),
    name: fullName(main),
    phone: phone10(main) ?? sorted.map(phone10).find((p) => p !== null) ?? null,
    wa_id: null,
    rfc: fits(rfc, 13),
    vin: fits(get(main, K.serie).toUpperCase(), 17),
    plates: fits(get(main, K.placas).toUpperCase(), 10),
    policy_number: fits(get(main, K.poliza), 60),
    policy_start_on: isDate(get(main, K.inicio)) ? get(main, K.inicio) : null,
    coverage: fits(coverage.join(' · '), 500),
    client_type: clientType(rows, input.today),
    lines: ['autos'],
    insurers: [...new Set(rows.map((r) => insurerOf(r.sheet)))].sort(byCodePoint),
    data,
    notes,
    cellCount: rows.reduce((n, r) => n + r.cells.length, 0),
  };
}

const newestStart = (d: ContactDraft): string => d.policy_start_on ?? '';

/**
 * One WhatsApp id per phone and agent. A phone shared by several people stays with the person whose
 * main policy is newest; the others keep it in their history with a note. Existing ids are never reused.
 */
export function assignPhones(
  drafts: readonly ContactDraft[],
  taken: ReadonlySet<string>,
): ContactDraft[] {
  const byPhone = new Map<string, ContactDraft[]>();
  for (const d of drafts)
    if (d.phone !== null) byPhone.set(d.phone, [...(byPhone.get(d.phone) ?? []), d]);
  const winner = new Map<string, ContactDraft>();
  for (const [p, ds] of byPhone) {
    const best = [...ds].sort((a, b) => newestStart(b).localeCompare(newestStart(a)))[0];
    if (best !== undefined) winner.set(p, best);
  }
  return drafts.map((d) => {
    if (d.phone === null) return d;
    const notes = [...d.notes];
    const shared = (byPhone.get(d.phone)?.length ?? 0) > 1;
    if (shared) notes.push(`teléfono ${d.phone} compartido con otra persona del Excel`);
    const exists = taken.has(`52${d.phone}`) || taken.has(`521${d.phone}`);
    if (exists)
      notes.push(`teléfono ${d.phone} ya era de un contacto de la agenda: posible duplicado`);
    const keeps = winner.get(d.phone) === d && !exists;
    return { ...d, wa_id: keeps ? `52${d.phone}` : null, notes };
  });
}

/** The row for public.contacts, with the review notes on top of the history. */
export function contactRow(d: ContactDraft, agentId: string): ContactInsert {
  const data = d.notes.length > 0 ? { '⚠ Revisar': d.notes.join('\n'), ...d.data } : d.data;
  return {
    agent_id: agentId,
    name: d.name,
    wa_id: d.wa_id,
    rfc: d.rfc,
    vin: d.vin,
    plates: d.plates,
    policy_number: d.policy_number,
    policy_start_on: d.policy_start_on,
    coverage: d.coverage,
    client_type: d.client_type,
    lines: [...d.lines],
    insurers: [...d.insurers],
    data,
  };
}
