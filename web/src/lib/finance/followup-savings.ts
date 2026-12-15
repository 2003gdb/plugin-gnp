// What following up clients is worth (owner, 2026-12-13):
// - Ahorraste: items marked Contactado or Atendido that a later insurer report shows paid or renewed.
// - Por recuperar: Por atender items still open (Pendiente and Contactado).
// - No se recuperó: policies cancelled after an unpaid-receipt alert nobody marked. A cancellation the
//   agent confirms ("Cancelada" in Por atender, or the policy form) is a normal case, never counted.
// Pure: it reads the same rows as the attention queue and never writes.
import type {
  AttentionTaskItem,
  QueueFollowupRow,
  QueueReceiptRow,
  QueueRenewalRow,
} from '@/lib/crm/attention-queue';
import {
  nextTermCommission,
  policyAmounts,
  remainingTermCommission,
  type FinancePolicy,
} from './schedule';

export interface SavingsFigure {
  readonly amount: number;
  /** Distinct clients (Ahorraste, Por recuperar) or policies (No se recuperó). */
  readonly count: number;
}

export interface FollowupSavings {
  readonly saved: SavingsFigure;
  readonly atRisk: SavingsFigure;
  readonly lost: SavingsFigure;
}

export interface SavingsInput {
  readonly today: string;
  /** Open Por atender items: urgent, next and contacted. */
  readonly openItems: readonly AttentionTaskItem[];
  readonly followups: readonly QueueFollowupRow[];
  readonly receipts: readonly QueueReceiptRow[];
  readonly renewals: readonly QueueRenewalRow[];
  readonly policies: readonly FinancePolicy[];
}

interface ItemKey {
  readonly kind: string;
  readonly policyNumber: string;
  /** Receipt folio for rechazo/cobranza. */
  readonly folio: string | null;
}

/** Splits the attention queue's item keys: rechazo|cobranza:<póliza>:<folio>, cancelacion:<póliza>, renovacion:<póliza>:<fin>. */
export function parseItemKey(key: string): ItemKey | null {
  const cut = key.indexOf(':');
  if (cut < 0) return null;
  const kind = key.slice(0, cut);
  const rest = key.slice(cut + 1);
  if (kind === 'rechazo' || kind === 'cobranza') {
    const at = rest.indexOf(':');
    if (at < 0) return null;
    return { kind, policyNumber: rest.slice(0, at), folio: rest.slice(at + 1) };
  }
  if (kind === 'renovacion') {
    const at = rest.lastIndexOf(':');
    return at < 0 ? null : { kind, policyNumber: rest.slice(0, at), folio: null };
  }
  if (kind === 'cancelacion') return { kind, policyNumber: rest, folio: null };
  return null;
}

const isPaid = (r: QueueReceiptRow): boolean =>
  r.report_kind === 'paid_receipts' || r.paid_on !== null;

// An unpaid receipt the agent could have chased. A cancellation by itself is not one: a confirmed
// cancellation is a normal case, not lost money (owner, 2026-12-14).
const isAlert = (r: QueueReceiptRow): boolean =>
  r.report_kind === 'pending_receipts' &&
  (r.channel === 'agent_collection' ||
    (r.channel === 'bank_debit' && r.carrier_status === 'rechazado'));

function receiptPeriod(receipts: readonly QueueReceiptRow[], key: ItemKey): string | null {
  const match = receipts.find(
    (r) =>
      r.policy_number === key.policyNumber &&
      (key.folio === null || r.external_folio === key.folio),
  );
  return match?.period_start ?? null;
}

class Tally {
  private amount = 0;
  private readonly who = new Set<string>();
  add(value: number, who: string): void {
    this.amount += value;
    this.who.add(who);
  }
  figure(): SavingsFigure {
    return { amount: Math.round(this.amount * 100) / 100, count: this.who.size };
  }
}

interface PolicyIndex {
  readonly byNumber: ReadonlyMap<string, FinancePolicy>;
  readonly byId: ReadonlyMap<string, FinancePolicy>;
}

function indexPolicies(policies: readonly FinancePolicy[]): PolicyIndex {
  const byNumber = new Map<string, FinancePolicy>();
  const byId = new Map<string, FinancePolicy>();
  for (const p of policies) {
    byId.set(p.id, p);
    if (p.policyNumber !== null && !byNumber.has(p.policyNumber)) byNumber.set(p.policyNumber, p);
  }
  return { byNumber, byId };
}

function findPolicy(
  index: PolicyIndex,
  policyId: string | null,
  policyNumber: string | null | undefined,
): FinancePolicy | undefined {
  return (
    (policyId === null ? undefined : index.byId.get(policyId)) ??
    (policyNumber === null || policyNumber === undefined
      ? undefined
      : index.byNumber.get(policyNumber))
  );
}

function atRiskValue(item: AttentionTaskItem, policy: FinancePolicy, input: SavingsInput): number {
  if (item.category === 'renovacion') return nextTermCommission(policy);
  const key = parseItemKey(item.itemKey);
  const from = key === null ? null : receiptPeriod(input.receipts, key);
  return remainingTermCommission(policy, from ?? input.today);
}

interface SavedCase {
  readonly key: ItemKey;
  readonly followup: QueueFollowupRow;
  readonly policy: FinancePolicy;
}

/** What a followed-up alert recovered, or null while the insurer has not shown it paid or renewed. */
function savedValue({ key, followup, policy }: SavedCase, input: SavingsInput): number | null {
  const after = (observedAt: string): boolean => observedAt > followup.contacted_at;
  if (key.kind === 'rechazo' || key.kind === 'cobranza') {
    const paid = input.receipts.some(
      (r) =>
        r.policy_number === key.policyNumber &&
        r.external_folio === key.folio &&
        isPaid(r) &&
        after(r.observed_at),
    );
    return paid
      ? remainingTermCommission(policy, receiptPeriod(input.receipts, key) ?? input.today)
      : null;
  }
  if (key.kind === 'renovacion') {
    const renewed =
      policy.renewed ||
      input.renewals.some(
        (r) =>
          r.policy_number === key.policyNumber &&
          (r.renewal_status === 'renovada' || (r.renewed_policy_number ?? '') !== '') &&
          after(r.observed_at),
      );
    return renewed ? nextTermCommission(policy) : null;
  }
  // cancelacion: the client paid again and the policy stayed alive.
  const kept =
    !policy.cancelled &&
    input.receipts.some(
      (r) => r.policy_number === key.policyNumber && isPaid(r) && after(r.observed_at),
    );
  return kept ? remainingTermCommission(policy, followup.contacted_at.slice(0, 10)) : null;
}

function tallyAtRisk(
  input: SavingsInput,
  index: PolicyIndex,
): { readonly figure: SavingsFigure; readonly openKeys: ReadonlySet<string> } {
  const tally = new Tally();
  const openKeys = new Set<string>();
  for (const item of input.openItems) {
    if (item.category === 'bot') continue;
    openKeys.add(item.itemKey);
    const policy = findPolicy(index, item.policyId, item.policyNumber);
    tally.add(
      policy === undefined ? 0 : atRiskValue(item, policy, input),
      item.contactId ?? item.clientName,
    );
  }
  return { figure: tally.figure(), openKeys };
}

function tallySaved(
  input: SavingsInput,
  index: PolicyIndex,
  openKeys: ReadonlySet<string>,
): SavingsFigure {
  const tally = new Tally();
  for (const followup of input.followups) {
    const key = followup.undone_at === null ? parseItemKey(followup.item_key) : null;
    if (key === null || openKeys.has(followup.item_key)) continue;
    const policy =
      index.byNumber.get(key.policyNumber) ?? findPolicy(index, followup.policy_id, null);
    const value = policy === undefined ? null : savedValue({ key, followup, policy }, input);
    if (value !== null) tally.add(value, followup.contact_id);
  }
  return tally.figure();
}

/** Policy numbers the agent marked Contactado or Atendido at least once. */
function followedNumbers(followups: readonly QueueFollowupRow[]): Set<string> {
  const followed = new Set<string>();
  for (const f of followups) {
    const key = f.undone_at === null ? parseItemKey(f.item_key) : null;
    if (key !== null) followed.add(key.policyNumber);
  }
  return followed;
}

/** The first day each policy showed an alert in an insurer report. */
function firstAlerts(receipts: readonly QueueReceiptRow[]): Map<string, string> {
  const alerted = new Map<string, string>();
  for (const r of receipts) {
    if (isAlert(r) && !alerted.has(r.policy_number)) {
      alerted.set(r.policy_number, r.period_start ?? r.observed_at.slice(0, 10));
    }
  }
  return alerted;
}

function tallyLost(input: SavingsInput): SavingsFigure {
  const followed = followedNumbers(input.followups);
  const alerted = firstAlerts(input.receipts);
  const tally = new Tally();
  for (const policy of input.policies) {
    const number = policy.policyNumber ?? '';
    const since = alerted.get(number);
    const counts = policy.cancelled && since !== undefined && !followed.has(number);
    if (!counts || policyAmounts(policy) === null) continue;
    tally.add(remainingTermCommission(policy, policy.cancelDate ?? since), policy.id);
  }
  return tally.figure();
}

export function computeFollowupSavings(input: SavingsInput): FollowupSavings {
  const index = indexPolicies(input.policies);
  const atRisk = tallyAtRisk(input, index);
  return {
    saved: tallySaved(input, index, atRisk.openKeys),
    atRisk: atRisk.figure,
    lost: tallyLost(input),
  };
}
