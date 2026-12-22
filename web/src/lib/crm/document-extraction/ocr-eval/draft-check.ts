// Eval only (see ../ocr.eval.ts). One client's documents merged the way the new-client review does
// (draft.ts), copy by copy: does checking documents against each other help? The old rule (the
// preferred document's value with its own status) is scored beside it.
import {
  fieldKey,
  initialDraft,
  PRIORITY,
  withDocument,
  type DraftState,
  type SourceData,
  type Target,
} from '@/components/crm/new-client/draft';
import { extract } from '@/components/crm/new-client/read-document';
import type { Slot } from '@/components/crm/new-client/use-document-reader';
import { PERSON_FIELDS, VEHICLE_FIELDS } from '@/lib/crm/new-client';
import { read, type ReadValue } from '../types';
import type { Sample } from './report';
import { emptyTally, outcome, percent, total, withCatalog, type Case, type Tally } from './score';

const TODAY = new Date();
const SLOT_OF: Readonly<Record<string, Slot>> = { ine: 'ine', poliza: 'poliza' };

/** The app's reading of one text, then its postal catalog check on the person (catalog.ts). */
function extracted(slot: Slot, text: string): SourceData {
  const data = extract(slot, text, TODAY);
  return data.person === undefined ? data : { ...data, person: withCatalog(data.person) };
}

/** Slot per case: INE and policy by reader; a vehicle document is a tarjeta or a factura by name. */
function slotOf(item: Case): Slot | undefined {
  if (item.reader === 'vehiculo') return item.name.includes('factura') ? 'factura' : 'tarjeta';
  return SLOT_OF[item.reader];
}

/**
 * Expected values: every document's truth for the group, in reverse priority so the preferred wins;
 * the RFC is the longest (the INE gives only 10 characters, the policy the full 13).
 */
function expected(cases: readonly Case[], group: readonly string[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const slot of [...PRIORITY].reverse())
    for (const item of cases.filter((c) => slotOf(c) === slot))
      for (const [key, value] of Object.entries(item.expect))
        if (
          group.includes(key) &&
          key !== 'gender' &&
          !(key === 'rfc' && (out[key] ?? '').length > value.length)
        )
          out[key] = value;
  return out;
}

function shown(state: DraftState, target: Target, field: string): ReadValue | undefined {
  const values = target.group === 'person' ? state.draft.person : state.draft.policies[0]?.vehicle;
  const value = values?.[field];
  if (value === undefined || value === '') return undefined;
  return read(value, !state.review.has(fieldKey(target, field)));
}

function preferred(
  docs: Partial<Record<Slot, SourceData>>,
  group: 'person' | 'vehicle',
  field: string,
) {
  return PRIORITY.map((slot) => docs[slot]?.[group]?.[field]).find((v) => v !== undefined);
}

interface Result {
  readonly old: Tally;
  readonly now: Tally;
  readonly misses: string[];
}

function scoreCopy(
  samples: readonly Sample[],
  want: Record<'person' | 'vehicle', Record<string, string>>,
  result: Result,
) {
  const docs: Partial<Record<Slot, SourceData>> = {};
  let state = initialDraft();
  for (const sample of samples) {
    const slot = slotOf(sample.item);
    if (slot === undefined || docs[slot] !== undefined) continue;
    const text = sample.files.map((file) => file.recta?.text ?? '').join('\n');
    docs[slot] = extracted(slot, text);
    state = withDocument(state, slot, docs[slot]);
  }
  const targets: readonly Target[] = [{ group: 'person' }, { group: 'vehicle', index: 0 }];
  for (const target of targets) {
    const group = target.group === 'person' ? 'person' : 'vehicle';
    for (const [field, value] of Object.entries(want[group])) {
      const got = shown(state, target, field);
      const now = outcome(value, got);
      result.now[now] += 1;
      result.old[outcome(value, preferred(docs, group, field))] += 1;
      if (now === 'wrong-leido')
        result.misses.push(`  ${samples[0]?.copy ?? ''} ${group}.${field} = "${got?.value ?? ''}"`);
    }
  }
}

/**
 * Treats all cases as one client: the first case per slot (an INE with both sides before one with the
 * back only) and each copy name across photos; a PDF has only its original and joins every copy.
 */
export function draftReport(cases: readonly Case[], samples: readonly Sample[]): string {
  const want = { person: expected(cases, PERSON_FIELDS), vehicle: expected(cases, VEHICLE_FIELDS) };
  const result: Result = { old: emptyTally(), now: emptyTally(), misses: [] };
  const copyNames = [...new Set(samples.map((s) => s.copy))];
  for (const copy of copyNames) {
    const ofCopy = samples.filter((s) => s.copy === copy || s.label === '[pdf]');
    scoreCopy(ofCopy, want, result);
  }
  const line = (label: string, t: Tally): string => {
    const n = total(t);
    const right = percent(t.ok + t['ok-revisar'], n);
    return `${label.padEnd(26)} ok ${percent(t.ok, n)}, right (any) ${right}, WRONG AS READ ${String(t['wrong-leido'])}, missing ${percent(t.missing, n)} (${String(n)} fields)`;
  };
  return [
    'whole client (all documents of one copy merged, recta pass):',
    line('preferred document only', result.old),
    line('checked across documents', result.now),
    'WRONG AS READ, checked across documents:',
    ...result.misses,
  ].join('\n');
}
