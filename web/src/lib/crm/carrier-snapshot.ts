// Carrier observation summaries, the per-policy snapshot, and its deduplication.
// Pure functions: zero I/O, browser-safe. Matching is by (insurer key, policy number key).
import { findCarrierByName } from '@/lib/carrier-import/registry';
import { mexicoToday } from './carrier-calendar';
import { carrierPolicyKey, insurerKey } from './carrier-keys';

export interface ReceiptObservationSummary {
  readonly carrier?: string | undefined;
  readonly policy_number: string;
  readonly external_folio: string;
  readonly report_kind: 'pending_receipts' | 'paid_receipts' | 'cancelled_receipts';
  readonly channel: 'bank_debit' | 'agent_collection' | 'unknown';
  readonly carrier_status: string | null;
  readonly amount_centavos?: number | null | undefined;
  readonly currency?: string | undefined;
  readonly period_start: string | null;
  readonly period_end: string | null;
  /** Carrier-reported end of the payment grace period (`YYYY-MM-DD`, e.g. Quálitas `VENCIMIENTO`). */
  readonly grace_end?: string | null | undefined;
  readonly paid_on?: string | null | undefined;
  readonly cancelled_on?: string | null | undefined;
  readonly source_as_of?: string | undefined;
  readonly is_additional_contribution: boolean;
  readonly observed_at: string;
}

export interface RenewalObservationSummary {
  readonly carrier?: string | undefined;
  readonly policy_number: string;
  readonly renewal_status:
    'renovada' | 'sin_renovacion_agil' | 'cancelada_no_renovable' | 'por_renovar' | 'otro';
  readonly end_on: string;
  readonly source_as_of?: string | undefined;
  readonly renewed_policy_number?: string | null | undefined;
  readonly observed_at: string;
}

/** Whole-policy cancellation reported by the carrier (e.g. Quálitas), with its cause. */
export interface PolicyCancellationSummary {
  readonly carrier?: string | undefined;
  readonly policy_number: string;
  readonly cancelled_on: string | null;
  readonly cause_code: string | null;
  readonly cause_text: string | null;
  readonly observed_at: string;
}

/** Observations indexed by `carrierPolicyKey(insurer, policy number)`. Read with `snapshotFor`. */
export interface CarrierPolicySnapshot {
  readonly receiptsByPolicy: ReadonlyMap<string, readonly ReceiptObservationSummary[]>;
  readonly renewalByPolicy: ReadonlyMap<string, RenewalObservationSummary>;
  readonly cancellationByPolicy: ReadonlyMap<string, PolicyCancellationSummary>;
  /** Receipts that left the pending report with no paid or cancelled trace: payment to confirm. */
  readonly unconfirmedByPolicy: ReadonlyMap<string, readonly ReceiptObservationSummary[]>;
  /** Paid receipt folios that later reappeared as pending in a newer snapshot: keep paid, flag review. */
  readonly paidConflictFoliosByPolicy: ReadonlyMap<string, ReadonlySet<string>>;
}

const EMPTY_FOLIO_SET: ReadonlySet<string> = new Set();

/** What the carrier reported for one policy (matched by insurer key + policy number key). */
export function snapshotFor(
  snapshot: CarrierPolicySnapshot,
  insurer: string | null | undefined,
  policyNumber: string | null | undefined,
): {
  readonly receipts: readonly ReceiptObservationSummary[];
  readonly renewal: RenewalObservationSummary | undefined;
  readonly cancellation: PolicyCancellationSummary | undefined;
  readonly unconfirmed: readonly ReceiptObservationSummary[];
  readonly paidConflictFolios: ReadonlySet<string>;
} {
  const key = carrierPolicyKey(insurer, policyNumber);
  return {
    receipts: snapshot.receiptsByPolicy.get(key) ?? [],
    renewal: snapshot.renewalByPolicy.get(key),
    cancellation: snapshot.cancellationByPolicy.get(key),
    unconfirmed: snapshot.unconfirmedByPolicy.get(key) ?? [],
    paidConflictFolios: snapshot.paidConflictFoliosByPolicy.get(key) ?? EMPTY_FOLIO_SET,
  };
}

/**
 * True when a pending receipt is the agent's to collect: the carrier says so, or the carrier
 * has no channel in its reports (registry `reportsChannel: false`) so it is always `unknown`.
 * An unknown channel is never read as a bank rejection; a carrier that does report a channel
 * keeps its unrecognized ones out of collection.
 */
export function isAgentCollection(r: {
  readonly carrier?: string | undefined;
  readonly channel: ReceiptObservationSummary['channel'];
}): boolean {
  if (r.channel === 'agent_collection') return true;
  return r.channel === 'unknown' && findCarrierByName(r.carrier)?.reportsChannel === false;
}

export const EMPTY_CARRIER_SNAPSHOT: CarrierPolicySnapshot = {
  receiptsByPolicy: new Map(),
  renewalByPolicy: new Map(),
  cancellationByPolicy: new Map(),
  unconfirmedByPolicy: new Map(),
  paidConflictFoliosByPolicy: new Map(),
};

const REPORT_KIND_TIE_PRIORITY: Readonly<Record<ReceiptObservationSummary['report_kind'], number>> =
  {
    pending_receipts: 1,
    cancelled_receipts: 2,
    paid_receipts: 3,
  };

function isNewerReceipt(
  candidate: ReceiptObservationSummary,
  current: ReceiptObservationSummary,
): boolean {
  const candidatePending = candidate.report_kind === 'pending_receipts';
  const currentPending = current.report_kind === 'pending_receipts';
  if (candidatePending !== currentPending) return currentPending;
  const candidateEvent = candidate.paid_on ?? candidate.cancelled_on;
  const currentEvent = current.paid_on ?? current.cancelled_on;
  if (candidateEvent != null && currentEvent != null && candidateEvent !== currentEvent) {
    return candidateEvent > currentEvent;
  }
  if (candidate.observed_at !== current.observed_at) {
    return candidate.observed_at > current.observed_at;
  }
  return (
    REPORT_KIND_TIE_PRIORITY[candidate.report_kind] >= REPORT_KIND_TIE_PRIORITY[current.report_kind]
  );
}

/** Deduplicates append-only receipt observations by (insurer, `external_folio`), preferring confirmed events and their effective dates. */
export function deduplicateLatestReceipts<T extends ReceiptObservationSummary>(
  observations: readonly T[],
): Map<string, T> {
  const latest = new Map<string, T>();
  for (const obs of observations) {
    const key = `${insurerKey(obs.carrier)}|${obs.external_folio}`;
    const prev = latest.get(key);
    if (prev === undefined || isNewerReceipt(obs, prev)) latest.set(key, obs);
  }
  return latest;
}

/** `renovada` and `cancelada_no_renovable` settle a renewal; `por_renovar` is only a forecast. */
function isTerminalRenewal(r: RenewalObservationSummary): boolean {
  return r.renewal_status === 'renovada' || r.renewal_status === 'cancelada_no_renovable';
}

/** Same renewal cycle: a terminal status beats `por_renovar`; equal kinds prefer the latest cutoff. */
function winsRenewal(
  candidate: RenewalObservationSummary,
  current: RenewalObservationSummary,
): boolean {
  const candidateTerminal = isTerminalRenewal(candidate);
  if (candidateTerminal !== isTerminalRenewal(current)) return candidateTerminal;
  const candidateDay = candidate.source_as_of ?? mexicoToday(new Date(candidate.observed_at));
  const currentDay = current.source_as_of ?? mexicoToday(new Date(current.observed_at));
  if (candidateDay !== currentDay) return candidateDay > currentDay;
  return candidate.observed_at >= current.observed_at;
}

/**
 * Deduplicates append-only renewal observations to one per (insurer, policy number key).
 * Within one renewal cycle (same end date) a terminal status beats `por_renovar` even when the
 * `por_renovar` upload is newer; between equal kinds the latest report cutoff wins. Across cycles
 * the latest expiration date wins.
 */
export function deduplicateLatestRenewals<T extends RenewalObservationSummary>(
  observations: readonly T[],
): Map<string, T> {
  const cycles = new Map<string, T>();
  for (const obs of observations) {
    const key = `${carrierPolicyKey(obs.carrier, obs.policy_number)}|${obs.end_on}`;
    const prev = cycles.get(key);
    if (prev === undefined || winsRenewal(obs, prev)) cycles.set(key, obs);
  }
  const latest = new Map<string, T>();
  for (const obs of cycles.values()) {
    const key = carrierPolicyKey(obs.carrier, obs.policy_number);
    const prev = latest.get(key);
    if (prev === undefined || obs.end_on > prev.end_on) latest.set(key, obs);
  }
  return latest;
}

function winsCancellation(candidate: PolicyCancellationSummary, current: PolicyCancellationSummary): boolean {
  const candidateDay = candidate.cancelled_on ?? mexicoToday(new Date(candidate.observed_at));
  const currentDay = current.cancelled_on ?? mexicoToday(new Date(current.observed_at));
  return candidateDay === currentDay
    ? candidate.observed_at >= current.observed_at
    : candidateDay > currentDay;
}

/** Deduplicates policy cancellations by effective cancellation day, then receipt time. */
export function deduplicateLatestCancellations<T extends PolicyCancellationSummary>(
  observations: readonly T[],
): Map<string, T> {
  const latest = new Map<string, T>();
  for (const obs of observations) {
    const key = carrierPolicyKey(obs.carrier, obs.policy_number);
    const prev = latest.get(key);
    if (prev === undefined || winsCancellation(obs, prev)) latest.set(key, obs);
  }
  return latest;
}

/**
 * Receipts seen in a superseded pending report that the current reports no longer carry: not
 * pending, not paid, not cancelled. The carrier does not say why (e.g. GNP lists a receipt as paid
 * only once its period starts), so the portal asks the agent to confirm instead of guessing.
 */
function unconfirmedByPolicyKey(
  previousPending: readonly ReceiptObservationSummary[],
  latestReceipts: ReadonlyMap<string, ReceiptObservationSummary>,
): Map<string, ReceiptObservationSummary[]> {
  const unseen = deduplicateLatestReceipts(
    previousPending.filter((r) => r.report_kind === 'pending_receipts'),
  );
  const out = new Map<string, ReceiptObservationSummary[]>();
  for (const [folioKey, obs] of unseen) {
    if (obs.is_additional_contribution || latestReceipts.has(folioKey)) continue;
    const key = carrierPolicyKey(obs.carrier, obs.policy_number);
    const group = out.get(key);
    if (group === undefined) out.set(key, [obs]);
    else group.push(obs);
  }
  return out;
}

function recordMaxDay(map: Map<string, string>, key: string, day: string): void {
  const prev = map.get(key);
  if (prev === undefined || day > prev) map.set(key, day);
}

/**
 * Finds paid receipts whose folio also appears as pending in a strictly later snapshot cutoff.
 * The confirmed payment still wins, but the policy surfaces a review marker instead of hiding it.
 */
function paidConflictFoliosByPolicyKey(
  observations: readonly ReceiptObservationSummary[],
  latestReceipts: ReadonlyMap<string, ReceiptObservationSummary>,
): Map<string, Set<string>> {
  const latestPaidDay = new Map<string, string>();
  const latestPendingDay = new Map<string, string>();
  for (const obs of observations) {
    if (obs.is_additional_contribution) continue;
    const folioKey = `${insurerKey(obs.carrier)}|${obs.external_folio}`;
    if (latestReceipts.get(folioKey)?.report_kind !== 'paid_receipts') continue;
    if (obs.report_kind === 'paid_receipts') {
      recordMaxDay(latestPaidDay, folioKey, obs.paid_on ?? mexicoToday(new Date(obs.observed_at)));
    } else if (obs.report_kind === 'pending_receipts') {
      recordMaxDay(
        latestPendingDay,
        folioKey,
        obs.source_as_of ?? mexicoToday(new Date(obs.observed_at)),
      );
    }
  }
  const out = new Map<string, Set<string>>();
  for (const [folioKey, pendingDay] of latestPendingDay) {
    const paidDay = latestPaidDay.get(folioKey);
    const winner = latestReceipts.get(folioKey);
    if (paidDay === undefined || winner === undefined || pendingDay <= paidDay) continue;
    const policyKey = carrierPolicyKey(winner.carrier, winner.policy_number);
    const folios = out.get(policyKey) ?? new Set<string>();
    folios.add(winner.external_folio);
    out.set(policyKey, folios);
  }
  return out;
}

/** Builds a policy-indexed snapshot from raw active (non-rolled-back) carrier observations. */
export function buildCarrierPolicySnapshot(
  receipts: readonly ReceiptObservationSummary[],
  renewals: readonly RenewalObservationSummary[],
  cancellations: readonly PolicyCancellationSummary[] = [],
): CarrierPolicySnapshot {
  const latestReceipts = deduplicateLatestReceipts(receipts);
  const receiptsByPolicy = new Map<string, ReceiptObservationSummary[]>();
  for (const obs of latestReceipts.values()) {
    const key = carrierPolicyKey(obs.carrier, obs.policy_number);
    const group = receiptsByPolicy.get(key);
    if (group === undefined) receiptsByPolicy.set(key, [obs]);
    else group.push(obs);
  }
  return {
    receiptsByPolicy,
    renewalByPolicy: deduplicateLatestRenewals(renewals),
    cancellationByPolicy: deduplicateLatestCancellations(cancellations),
    unconfirmedByPolicy: new Map(),
    paidConflictFoliosByPolicy: paidConflictFoliosByPolicyKey(receipts, latestReceipts),
  };
}

/** The same snapshot plus the receipts that left the pending report since `previousPending`. */
export function withUnconfirmedPayments(
  snapshot: CarrierPolicySnapshot,
  previousPending: readonly ReceiptObservationSummary[],
): CarrierPolicySnapshot {
  const current = new Map<string, ReceiptObservationSummary>();
  for (const group of snapshot.receiptsByPolicy.values()) {
    for (const r of group) current.set(`${insurerKey(r.carrier)}|${r.external_folio}`, r);
  }
  return { ...snapshot, unconfirmedByPolicy: unconfirmedByPolicyKey(previousPending, current) };
}
