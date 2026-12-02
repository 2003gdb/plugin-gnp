// From a workbook to the contacts to insert, with the counts that prove nothing was lost.
import type { Workbook } from 'exceljs';
import {
  assignPhones,
  draftContact,
  groupPeople,
  type BuildInput,
  type ContactDraft,
} from './build.ts';
import { K, get } from './checks.ts';
import { parseSheet, type SourceRow } from './sheet.ts';

export interface ImportPlan {
  readonly drafts: readonly ContactDraft[];
  readonly counts: {
    readonly sheets: Record<string, { records: number; totalCells: number; noiseCells: number }>;
    readonly rows: number;
    readonly contacts: number;
    readonly withPhone: number;
    readonly withoutPhone: number;
    readonly withNotes: number;
    readonly redactedCells: number;
    readonly cellsInContacts: number;
    readonly cellsNotData: number;
    readonly cellsTotal: number;
    /** Template rows by header: how many, and how many distinct values (values stay private). */
    readonly templateRows: Record<string, { rows: number; distinctValues: number }>;
  };
}

function duplicatePolicyNotes(rows: readonly SourceRow[]): Map<string, string> {
  const by = new Map<string, SourceRow[]>();
  for (const r of rows) {
    const p = get(r, K.poliza);
    if (p !== '') by.set(p, [...(by.get(p) ?? []), r]);
  }
  const notes = new Map<string, string>();
  for (const [p, rs] of by) {
    if (rs.length < 2) continue;
    const places = rs.map((r) => `${r.sheet}!${String(r.row)}`).join(', ');
    for (const r of rs)
      notes.set(`${r.sheet}!${String(r.row)}`, `póliza ${p} repetida en ${places}`);
  }
  return notes;
}

function templateSummary(
  singles: readonly { key: string; value: string }[],
): ImportPlan['counts']['templateRows'] {
  const by = new Map<string, Set<string>>();
  const rows = new Map<string, number>();
  for (const s of singles) {
    by.set(s.key, (by.get(s.key) ?? new Set()).add(s.value));
    rows.set(s.key, (rows.get(s.key) ?? 0) + 1);
  }
  return Object.fromEntries(
    [...by].map(([k, v]) => [k, { rows: rows.get(k) ?? 0, distinctValues: v.size }]),
  );
}

export function planImport(
  wb: Workbook,
  input: BuildInput,
  taken: ReadonlySet<string>,
): ImportPlan {
  const parsed = wb.worksheets.map(parseSheet);
  const rows = parsed.flatMap((s) => s.records);
  const dup = duplicatePolicyNotes(rows);
  const drafts = assignPhones(
    groupPeople(rows).map((g) => {
      const d = draftContact(g, input);
      const extra = g.flatMap((r) => dup.get(`${r.sheet}!${String(r.row)}`) ?? []).map((n) => n);
      return extra.length > 0 ? { ...d, notes: [...d.notes, ...new Set(extra)] } : d;
    }),
    taken,
  );
  const cellsInContacts = drafts.reduce((n, d) => n + d.cellCount, 0);
  const cellsNotData = parsed.reduce((n, s) => n + s.noiseCells, 0);
  const cellsTotal = parsed.reduce((n, s) => n + s.totalCells, 0);
  if (cellsInContacts + cellsNotData !== cellsTotal) {
    throw new Error(
      `cell accounting failed: ${String(cellsInContacts)} + ${String(cellsNotData)} != ${String(cellsTotal)}`,
    );
  }
  return {
    drafts,
    counts: {
      sheets: Object.fromEntries(
        parsed.map((s) => [
          s.name,
          { records: s.records.length, totalCells: s.totalCells, noiseCells: s.noiseCells },
        ]),
      ),
      rows: rows.length,
      contacts: drafts.length,
      withPhone: drafts.filter((d) => d.wa_id !== null).length,
      withoutPhone: drafts.filter((d) => d.wa_id === null).length,
      withNotes: drafts.filter((d) => d.notes.length > 0).length,
      redactedCells: parsed.reduce((n, s) => n + s.redactedCells, 0),
      cellsInContacts,
      cellsNotData,
      cellsTotal,
      templateRows: templateSummary(parsed.flatMap((s) => s.singles)),
    },
  };
}
