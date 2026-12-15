// The Pólizas tab (owner, 2026-12-10): one row per policy, because one person can have several
// policies with several insurers. Only the newest term of a renewed policy shows. Each row carries the
// contratante, so a click opens that client's panel. Rows are built and filtered here, the same way on
// the server and in the browser's filter cache.
import type { ClientType } from '@/types';
import {
  classifyPolicy,
  compareClientUrgency,
  snapshotFor,
  type CarrierPolicySnapshot,
  type PortfolioState,
} from './carrier-status';
import { fuzzyMatcher, normalizeSearch } from './fuzzy';
import type { ListQuery } from './list-query';

export interface RawPolicy {
  readonly id: string;
  readonly insurer: string;
  readonly line: string | null;
  readonly policy_number: string | null;
  readonly previous_policy_number: string | null;
  readonly renewal_policy_number: string | null;
  readonly end_on: string | null;
  readonly cancelled: boolean;
  readonly cancel_ot: string | null;
  readonly cancel_date: string | null;
  /** The contratante (the query keeps that role only). */
  readonly policy_people: readonly {
    readonly contacts: {
      readonly id: string;
      readonly name: string;
      readonly phone: string | null;
      readonly wa_id: string | null;
      readonly client_type: ClientType;
      readonly search_text: string | null;
    } | null;
  }[];
}

export interface PolicyListRow {
  readonly id: string;
  readonly contactId: string;
  readonly clientName: string;
  readonly phone: string | null;
  readonly waId: string | null;
  readonly clientType: ClientType;
  readonly number: string | null;
  readonly line: string | null;
  readonly insurer: string;
  readonly state: PortfolioState;
  readonly urgencyRank: number;
  readonly urgencyDays: number | null;
  readonly urgencyReason: string | null;
  readonly endOn: string | null;
  /** The agent confirmed the cancellation (the carrier's report alone does not). */
  readonly cancelled: boolean;
}

/**
 * Current policies (renewed terms left out), sorted most urgent first. `q` narrows by fuzzy search
 * (a typo or two still finds the person) and then puts the closest match first, urgency breaking ties.
 */
export function buildPolicyRows(
  raw: readonly RawPolicy[],
  { snapshot, today, q = '' }: { snapshot: CarrierPolicySnapshot; today: string; q?: string },
): PolicyListRow[] {
  const renewed = new Set(raw.flatMap((p) => p.previous_policy_number ?? []));
  const searching = normalizeSearch(q) !== '';
  const match = fuzzyMatcher(q);
  const scores = new Map<string, number>();
  const rows = raw.flatMap((p): PolicyListRow[] => {
    const person = p.policy_people[0]?.contacts;
    if (person == null) return [];
    if (p.policy_number !== null && renewed.has(p.policy_number)) return [];
    if (searching) {
      const score = match(
        [person.name, person.search_text, person.phone, p.policy_number].join(' '),
      );
      if (score === 0) return [];
      scores.set(p.id, score);
    }
    const number = p.policy_number;
    const { receipts, renewal, cancellation } = snapshotFor(snapshot, p.insurer, number);
    const c = classifyPolicy({
      policy: p,
      receipts,
      renewal,
      cancellation,
      today,
      renewedPolicyNumbers: renewed,
    });
    return [
      {
        id: p.id,
        contactId: person.id,
        clientName: person.name,
        phone: person.phone,
        waId: person.wa_id,
        clientType: person.client_type,
        number,
        line: p.line,
        insurer: p.insurer,
        state: c.state,
        urgencyRank: c.urgencyRank,
        urgencyDays: c.daysUntil,
        urgencyReason: c.reason,
        endOn: p.end_on,
        cancelled: p.cancelled,
      },
    ];
  });
  return rows.sort((a, b) => {
    const closer = (scores.get(b.id) ?? 0) - (scores.get(a.id) ?? 0);
    if (closer !== 0) return closer;
    return compareClientUrgency(
      { urgencyRank: a.urgencyRank, urgencyDays: a.urgencyDays, name: a.clientName },
      { urgencyRank: b.urgencyRank, urgencyDays: b.urgencyDays, name: b.clientName },
    );
  });
}

/** The Pólizas filters other than search: insurer, ramo, estado and the client's stage. */
export function filterPolicyRows(
  rows: readonly PolicyListRow[],
  query: ListQuery,
): PolicyListRow[] {
  return rows.filter(
    (r) =>
      (query.insurer === null || r.insurer === query.insurer) &&
      (query.line == null || r.line === query.line) &&
      (query.estado == null || r.state === query.estado) &&
      (query.type === null || r.clientType === query.type),
  );
}
