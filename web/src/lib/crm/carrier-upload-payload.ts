// Pure helpers: guardrail stage for an uploaded file and the observation payload for
// `apply_carrier_upload_batch` (contract: docs/portal/multi-carrier-import-plan.md §12).
import type {
  CanonicalIssuedPolicyObservation,
  CanonicalPolicyCancellationObservation,
  CanonicalReceiptObservation,
  CanonicalRenewalObservation,
  ParsedCarrierFileResult,
} from '@/lib/carrier-import/types';
import { normalizeHeaderKey } from '@/lib/carrier-import/core/values';
import type { Json } from '@/types/database';

export type DbCarrierReceiptStatus =
  'pendiente' | 'pendiente_exigible' | 'rechazado' | 'pagado' | 'cancelado' | 'otro';

export interface ParsedUploadedFile {
  readonly fileName: string;
  readonly parsed: ParsedCarrierFileResult;
}

export type UploadGuardrailStage = 'blocked' | 'needs_confirmation' | 'ready';

/** Maps a canonical receipt observation to the SQL CHECK-constrained `carrier_status` value. */
export function toDbCarrierReceiptStatus(
  obs: Pick<CanonicalReceiptObservation, 'reportKind' | 'rawCarrierStatus'>,
): DbCarrierReceiptStatus {
  if (obs.reportKind === 'paid_receipts') return 'pagado';
  if (obs.reportKind === 'cancelled_receipts') return 'cancelado';
  const key = normalizeHeaderKey(obs.rawCarrierStatus ?? '');
  if (key.includes('RECHAZ')) return 'rechazado';
  if (key.includes('EXIGIBLE')) return 'pendiente_exigible';
  if (key === '' || key.includes('PENDIENTE')) return 'pendiente';
  return 'otro';
}

/** True when a file cannot be safely imported without being re-downloaded. */
export function hasRepeatedRenewal(parsed: ParsedCarrierFileResult): boolean {
  return (
    new Set(parsed.renewals.map(({ policyNumber }) => policyNumber)).size < parsed.renewals.length
  );
}

export function isBlockedFile(parsed: ParsedCarrierFileResult): boolean {
  return (
    parsed.fileError !== undefined ||
    parsed.detectionMode === 'unrecognized' ||
    parsed.carrier === null ||
    parsed.reportKind === null ||
    parsed.insurerLabel === null ||
    parsed.sourceReport === null ||
    parsed.guardrails.includes('scientific_notation_corrupted') ||
    parsed.guardrails.includes('empty_report') ||
    parsed.guardrails.includes('duplicate_folio_in_file') ||
    hasRepeatedRenewal(parsed)
  );
}

/** True when a file requires explicit confirmation before applying. */
export function needsConfirmationFile(parsed: ParsedCarrierFileResult): boolean {
  return (
    parsed.detectionMode === 'fallback_needs_confirmation' ||
    parsed.guardrails.includes('filtered_subset_suspected')
  );
}

/** Evaluates guardrail stage across all uploaded files. */
export function evaluateUploadStage(
  files: readonly ParsedUploadedFile[],
  confirmGuardrails: boolean,
): UploadGuardrailStage {
  if (files.some(({ parsed }) => isBlockedFile(parsed))) return 'blocked';
  if (!confirmGuardrails && files.some(({ parsed }) => needsConfirmationFile(parsed))) {
    return 'needs_confirmation';
  }
  return 'ready';
}

function receiptToRpcItem(obs: CanonicalReceiptObservation): Json {
  return {
    policy_number: obs.policyNumber,
    external_folio: obs.folio,
    line: obs.lineOfBusiness,
    client_name: obs.clientName.slice(0, 200),
    client_name_key: obs.clientNameKey.slice(0, 200),
    amount_centavos: obs.amountCentavos,
    currency: obs.currency.slice(0, 10),
    period_start: obs.periodStart,
    period_end: obs.periodEnd,
    channel: obs.channel,
    receipt_type: obs.receiptType !== null ? obs.receiptType.slice(0, 80) : null,
    carrier_status: toDbCarrierReceiptStatus(obs),
    raw_carrier_status: obs.rawCarrierStatus !== null ? obs.rawCarrierStatus.slice(0, 200) : null,
    paid_on: obs.paymentDate,
    cancelled_on: obs.cancellationDate,
    is_additional_contribution: obs.isAdditionalContribution,
    source_row_number: obs.sourceRowNumber,
    extra: obs.extra,
  };
}

function renewalToRpcItem(ren: CanonicalRenewalObservation): Json {
  return {
    policy_number: ren.policyNumber,
    renewed_policy_number: ren.renewedPolicyNumber,
    policy_version: ren.policyVersion !== null ? ren.policyVersion.slice(0, 20) : null,
    line: ren.lineOfBusiness,
    client_name: ren.policyholderName.slice(0, 200),
    client_name_key: ren.policyholderNameKey.slice(0, 200),
    vehicle_description:
      ren.vehicleDescription !== null ? ren.vehicleDescription.slice(0, 200) : null,
    low_mileage_badge: ren.lowMileageBadge !== null ? ren.lowMileageBadge.slice(0, 60) : null,
    renewal_status: ren.status,
    raw_carrier_status: ren.rawCarrierStatus.slice(0, 200),
    rejection_reason: ren.rejectionReason !== null ? ren.rejectionReason.slice(0, 200) : null,
    start_on: ren.coverageStartDate,
    end_on: ren.coverageEndDate,
    payment_frequency: ren.paymentFrequency !== null ? ren.paymentFrequency.slice(0, 40) : null,
    channel: ren.channel,
    previous_premium_centavos: ren.previousPremiumCentavos,
    new_premium_centavos: ren.newPremiumCentavos,
    source_row_number: ren.sourceRowNumber,
    extra: ren.extra,
  };
}

function policyCancellationToRpcItem(obs: CanonicalPolicyCancellationObservation): Json {
  return {
    policy_number: obs.policyNumber,
    client_name: obs.clientName.slice(0, 200),
    client_name_key: obs.clientNameKey.slice(0, 200),
    cancelled_on: obs.cancelledOn,
    cause_code: obs.causeCode !== null ? obs.causeCode.slice(0, 40) : null,
    cause_text: obs.causeText !== null ? obs.causeText.slice(0, 200) : null,
    premium_centavos: obs.premiumCentavos,
    currency: obs.currency.slice(0, 10),
    payment_frequency: obs.paymentFrequency !== null ? obs.paymentFrequency.slice(0, 40) : null,
    source_row_number: obs.sourceRowNumber,
    extra: obs.extra,
  };
}

function issuedPolicyToRpcItem(obs: CanonicalIssuedPolicyObservation): Json {
  return {
    policy_number: obs.policyNumber,
    endorsement: obs.endorsement,
    line: obs.lineOfBusiness,
    client_name: obs.clientName.slice(0, 200),
    client_name_key: obs.clientNameKey.slice(0, 200),
    issued_on: obs.issuedOn,
    start_on: obs.startOn,
    premium_centavos: obs.totalPremiumCentavos,
    currency: obs.currency.slice(0, 10),
    source_row_number: obs.sourceRowNumber,
    extra: obs.extra,
  };
}

/**
 * Builds a JSONB file entry accepted by the observation staging RPC.
 * Throws for files without a recognized carrier and report: those are blocked before apply.
 */
export function buildApplyUploadPayload(entry: ParsedUploadedFile): Json {
  const { fileName, parsed } = entry;
  if (
    parsed.carrier === null ||
    parsed.reportKind === null ||
    parsed.insurerLabel === null ||
    parsed.sourceReport === null
  ) {
    throw new Error('Cannot build an apply payload for an unrecognized carrier report.');
  }
  const detectionMode = parsed.detectionMode === 'exact' ? 'exact' : 'fallback_confirmed';
  return {
    carrier: parsed.carrier,
    insurer_label: parsed.insurerLabel,
    report_kind: parsed.reportKind,
    source_report: parsed.sourceReport,
    source_as_of: parsed.sourceAsOf,
    file_name: fileName.slice(0, 255),
    file_sha256: parsed.fileSha256,
    header_signature: parsed.headerSignature.slice(0, 500),
    detection_mode: detectionMode,
    counts: {
      total_data_rows: parsed.stats.totalDataRows,
      parsed_rows: parsed.stats.parsedRows,
      skipped_rows: parsed.stats.skippedRows,
      error_count: parsed.stats.errorCount,
      duplicate_folio_count: parsed.stats.duplicateFolioCount,
    },
    guardrails: [...parsed.guardrails],
    row_errors: parsed.rowErrors.slice(0, 100).map((err) => ({
      row: err.row,
      column: err.column,
      code: err.code,
    })),
    receipts: parsed.receipts.map(receiptToRpcItem),
    renewals: parsed.renewals.map(renewalToRpcItem),
    policy_cancellations: parsed.policyCancellations.map(policyCancellationToRpcItem),
    issued_policies: parsed.issuedPolicies.map(issuedPolicyToRpcItem),
  };
}
