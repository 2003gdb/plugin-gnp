// Carrier observation summaries, the per-policy snapshot, and its deduplication.
// Pure functions: zero I/O, browser-safe. Matching is by (insurer key, policy number key).
import { findCarrierByName } from '@/lib/carrier-import/registry';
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
  readonly paid_on?: string | null | undefined;
  readonly cancelled_on?: string | null | undefined;
  readonly is_additional_contribution: boolean;
  readonly observed_at: string;
}

export interface RenewalObservationSummary {
  readonly carrier?: string | undefined;
  readonly policy_number: string;
  readonly renewal_status:
    'renovada' | 'sin_renovacion_agil' | 'cancelada_no_renovable' | 'por_renovar' | 'otro';
  readonly end_on: string;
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
}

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
} {
  const key = carrierPolicyKey(insurer, policyNumber);
  return {
    receipts: snapshot.receiptsByPolicy.get(key) ?? [],
    renewal: snapshot.renewalByPolicy.get(key),
    cancellation: snapshot.cancellationByPolicy.get(key),
    unconfirmed: snapshot.unconfirmedByPolicy.get(key) ?? [],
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
  if (candidate.observed_at !== current.observed_at) {
    return candidate.observed_at > current.observed_at;
  }
  return (
    REPORT_KIND_TIE_PRIORITY[candidate.report_kind] >= REPORT_KIND_TIE_PRIORITY[current.report_kind]
  );
}

/** Deduplicates append-only receipt observations by (insurer, `external_folio`), keeping latest `observed_at`. */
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

/** Same renewal cycle: a terminal status beats `por_renovar` whatever the upload order. */
function winsRenewal(
  candidate: RenewalObservationSummary,
  current: RenewalObservationSummary,
): boolean {
  const candidateTerminal = isTerminalRenewal(candidate);
  if (candidateTerminal !== isTerminalRenewal(current)) return candidateTerminal;
  return candidate.observed_at >= current.observed_at;
}

/**
 * Deduplicates append-only renewal observations to one per (insurer, policy number key).
 * Within one renewal cycle (same end date) a terminal status beats `por_renovar` even when the
 * `por_renovar` upload is newer; between equal kinds the newer `observed_at` wins. Across cycles
 * the latest `observed_at` wins.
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
    if (prev === undefined || obs.observed_at >= prev.observed_at) latest.set(key, obs);
  }
  return latest;
}

/** Deduplicates policy cancellations by (insurer, policy number key), keeping latest `observed_at`. */
export function deduplicateLatestCancellations<T extends PolicyCancellationSummary>(
  observations: readonly T[],
): Map<string, T> {
  const latest = new Map<string, T>();
  for (const obs of observations) {
    const key = carrierPolicyKey(obs.carrier, obs.policy_number);
    const prev = latest.get(key);
    if (prev === undefined || obs.observed_at >= prev.observed_at) latest.set(key, obs);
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
