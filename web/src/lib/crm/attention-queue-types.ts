// Types for the Momento 2 attention queue (inputs, candidate tasks and the built queue).
import type { CarrierReportKind } from '@/lib/carrier-import/types';
import type { Reason } from './attention-reasons';
import type { ReportChecklistGroup } from './report-checklist';
import type {
  PaymentGraceState,
  PolicyCancellationSummary,
  ReceiptObservationSummary,
  RenewalObservationSummary,
} from './carrier-status';

export type FollowupStatus = 'pendiente' | 'contactado' | 'atendido';
export type AttentionMilestone = 'urgent' | 'next' | 'contacted' | 'done';
export type AttentionCategory = 'rechazo' | 'renovacion' | 'cobranza' | 'cancelacion' | 'bot';
export type AttentionTone = 'red' | 'amber' | 'blue' | 'green';

export interface AttentionTaskItem {
  readonly itemKey: string;
  readonly milestone: AttentionMilestone;
  readonly baseMilestone: 'urgent' | 'next';
  readonly followupStatus: FollowupStatus;
  readonly category: AttentionCategory;
  readonly contactId: string | null;
  readonly policyId: string | null;
  readonly policyNumber?: string | null | undefined;
  readonly externalFolio?: string | null | undefined;
  readonly clientName: string;
  readonly phone: string | null;
  readonly waDigits: string | null;
  readonly shortTag: string;
  readonly tone: AttentionTone;
  readonly policySummary: string;
  /** Insurer and ramo of the policy, for the Póliza column. */
  readonly insurer?: string | null | undefined;
  readonly line?: string | null | undefined;
  readonly amountSummary: string | null;
  /** Carrier-given cause (e.g. "Cancelada por falta de pago"); only on policy cancellations. */
  readonly detail?: string | null | undefined;
  readonly suggestedSnoozeDays: number;
  readonly contactedAt: string | null;
  readonly resolvedAt?: string | null | undefined;
  readonly snoozeUntil: string | null;
  readonly daysUntil: number | null;
  /** Grace state for overdue unpaid receipts (cobranza & rechazo): still covered vs past grace. */
  readonly graceState?: PaymentGraceState | null | undefined;
  /** Remaining calendar days in the grace period (0 = last day), when `graceState === 'in_grace'`. */
  readonly graceDaysLeft?: number | null | undefined;
  /** End date of the payment grace period (`YYYY-MM-DD`), when applicable. */
  readonly graceEnd?: string | null | undefined;
  /** True when the carrier explicitly reported 0 grace days (e.g. Quálitas subsequent receipts). */
  readonly hasZeroGrace?: boolean | undefined;
  readonly previousPremiumCentavos?: number | null | undefined;
  readonly newPremiumCentavos?: number | null | undefined;
  readonly renewalStatus?: string | null | undefined;
  readonly conversationId?: string | undefined;
}

/** Last upload of one insurer (the label comes from the insurer's own uploads). */
export interface CarrierFreshness {
  readonly carrier: string;
  readonly label: string;
  readonly lastUploadAt: string;
  readonly daysSinceLastUpload: number;
  readonly isStale: boolean;
}

export interface UploadFreshness {
  /** Most recent upload of any insurer. */
  readonly lastUploadAt: string | null;
  /** One entry per insurer that has uploads, most recent first. */
  readonly byCarrier: readonly CarrierFreshness[];
  readonly uploadsByKind: Readonly<Partial<Record<CarrierReportKind, string>>>;
  readonly daysSinceLastUpload: number | null;
  readonly isStale: boolean;
  readonly hasAnyUpload: boolean;
  readonly reportChecklist: readonly ReportChecklistGroup[];
}

export interface AttentionQueue {
  readonly urgent: readonly AttentionTaskItem[];
  readonly next: readonly AttentionTaskItem[];
  readonly contacted: readonly AttentionTaskItem[];
  readonly done: readonly AttentionTaskItem[];
  readonly freshness: UploadFreshness;
  readonly counts: {
    readonly urgent: number;
    readonly next: number;
    readonly contacted: number;
    readonly done: number;
  };
  readonly hasBotEngine: boolean;
}

export interface QueueUploadRow {
  readonly carrier: string;
  readonly report_kind: CarrierReportKind;
  readonly uploaded_at: string;
  readonly source_as_of?: string | null | undefined;
  readonly source_report?: string | null;
}

export interface QueueReceiptRow extends ReceiptObservationSummary {
  readonly carrier: string;
  readonly line: string | null;
  readonly client_name: string;
  readonly amount_centavos: number;
  readonly currency: string;
  readonly raw_carrier_status: string | null;
  readonly paid_on: string | null;
  readonly cancelled_on: string | null;
}

export interface QueueRenewalRow extends RenewalObservationSummary {
  readonly carrier: string;
  readonly line: string;
  readonly client_name: string;
  readonly vehicle_description: string | null;
  readonly rejection_reason: string | null;
  readonly start_on: string | null;
  readonly payment_frequency: string | null;
  readonly channel: 'bank_debit' | 'agent_collection' | 'unknown';
  readonly previous_premium_centavos: number | null;
  readonly new_premium_centavos: number | null;
}

export interface QueuePolicyCancellationRow extends PolicyCancellationSummary {
  readonly carrier: string;
  readonly client_name: string;
  readonly premium_centavos: number | null;
  readonly currency: string;
}

export interface QueuePolicyRow {
  readonly id: string;
  readonly insurer: string;
  readonly policy_number: string | null;
  readonly previous_policy_number: string | null;
  readonly renewal_policy_number: string | null;
  readonly line: string | null;
  readonly end_on: string | null;
  readonly cancelled: boolean;
  readonly cancel_date: string | null;
  readonly payment_frequency: string | null;
  readonly total_premium: number | null;
}

export interface QueuePolicyPersonRow {
  readonly policy_id: string;
  readonly contact_id: string;
  readonly role: string;
}

export interface QueueContactRow {
  readonly id: string;
  readonly name: string;
  readonly phone: string | null;
  readonly wa_id: string | null;
}

export interface QueueFollowupRow {
  readonly item_key: string;
  readonly contact_id: string;
  readonly policy_id: string | null;
  readonly reason: string;
  readonly status?: 'contactado' | 'atendido' | undefined;
  readonly contacted_at: string;
  readonly resolved_at?: string | null | undefined;
  readonly snooze_until: string | null;
  readonly undone_at: string | null;
}

export interface QueueBotCaseRow {
  readonly conversationId: string;
  readonly contactId: string | null;
  readonly clientName: string;
  readonly phone: string | null;
  readonly reason: Reason;
  readonly since: string | null;
}

export interface BuildAttentionQueueInput {
  readonly today?: string | undefined;
  readonly uploads: readonly QueueUploadRow[];
  readonly receipts: readonly QueueReceiptRow[];
  readonly renewals: readonly QueueRenewalRow[];
  /** Whole-policy cancellations with cause (Quálitas). Optional: GNP has none. */
  readonly policyCancellations?: readonly QueuePolicyCancellationRow[] | undefined;
  readonly policies: readonly QueuePolicyRow[];
  readonly policyPeople: readonly QueuePolicyPersonRow[];
  readonly contacts: readonly QueueContactRow[];
  readonly followups: readonly QueueFollowupRow[];
  readonly hasBotEngine: boolean;
  readonly botCases?: readonly QueueBotCaseRow[] | undefined;
}

export interface CandidateTask {
  readonly item: AttentionTaskItem;
  readonly latestObservedAt: string | null;
  readonly endOn: string | null;
}

export interface PolicyIndex {
  /** Keyed by `carrierPolicyKey(insurer, policy number)`. */
  readonly policyByKey: ReadonlyMap<string, QueuePolicyRow>;
  readonly contactByPolicyId: ReadonlyMap<string, QueueContactRow>;
  /** `carrierPolicyKey` of every policy that has a newer term. */
  readonly renewedKeys: ReadonlySet<string>;
}

export interface CancellationSummary {
  readonly carrier: string;
  readonly line: string | null;
  readonly clientName: string;
  readonly amountCentavos: number | null;
  readonly currency: string;
  readonly observedAt: string;
  readonly detail: string | null;
  /** Policy number as the carrier wrote it (shown to the agent). */
  readonly policyNumber: string;
}
