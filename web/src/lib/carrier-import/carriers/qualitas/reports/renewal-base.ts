// Builds the renewal observation fields every Quálitas renewal report shares.
import { buildRawRow } from '../../../core/table.ts';
import { nameTokenSetKey, normalizeNameKey } from '../../../core/values.ts';
import type { ReportParseInput } from '../../../spec.ts';
import type { CanonicalRenewalObservation, CanonicalRenewalStatus } from '../../../types.ts';
import type { RowCtx } from './row-read.ts';

export interface RenewalParts {
  readonly policyNumber: string;
  readonly policyholderName: string;
  readonly coverageEndDate: string;
  readonly status: CanonicalRenewalStatus;
  readonly rawCarrierStatus: string;
  readonly vehicleDescription?: string | null;
  readonly rejectionReason?: string | null;
  readonly paymentFrequency?: string | null;
  readonly renewedPolicyNumber?: string | null;
  readonly extra: Readonly<Record<string, string | null>>;
}

export function renewalObservation(
  ctx: RowCtx,
  input: ReportParseInput,
  parts: RenewalParts,
): CanonicalRenewalObservation {
  const extra: Record<string, string> = {};
  for (const [key, value] of Object.entries(parts.extra)) {
    if (value !== null && value !== '') extra[key] = value;
  }
  return {
    carrier: 'qualitas',
    reportKind: 'renewals',
    lineOfBusiness: 'autos',
    policyholderName: parts.policyholderName,
    policyholderNameKey: normalizeNameKey(parts.policyholderName),
    policyholderNameTokens: nameTokenSetKey(parts.policyholderName),
    vehicleDescription: parts.vehicleDescription ?? null,
    lowMileageBadge: null,
    coverageStartDate: null,
    coverageEndDate: parts.coverageEndDate,
    status: parts.status,
    rawCarrierStatus: parts.rawCarrierStatus,
    rejectionReason: parts.rejectionReason ?? null,
    policyNumber: parts.policyNumber,
    policyVersion: null,
    paymentFrequency: parts.paymentFrequency ?? null,
    channel: 'unknown',
    rawChannel: '',
    previousPremiumCentavos: null,
    newPremiumCentavos: null,
    currency: 'MXN',
    renewedPolicyNumber: parts.renewedPolicyNumber ?? null,
    isAdditionalContribution: false,
    sourceRowNumber: ctx.row.rowNumber,
    rawRow: buildRawRow(input.headers, ctx.row.values),
    extra,
  };
}
