// Canonical types for multi-carrier portfolio imports.
// Pure data contracts: zero I/O, zero PII in errors or guardrails.

/** Supported carrier portal identifiers; open string union for future insurers. */
export type CarrierId = 'gnp' | 'qualitas' | (string & {});

/** Logical report types ingested from carrier portals. */
export type CarrierReportKind =
  | 'pending_receipts'
  | 'paid_receipts'
  | 'cancelled_receipts'
  | 'renewals'
  | 'policy_cancellations'
  | 'issued_policies';

/** Receipt-specific report kinds (Cobranza CSVs). */
export type ReceiptReportKind = Exclude<
  CarrierReportKind,
  'renewals' | 'policy_cancellations' | 'issued_policies'
>;

/** Canonical insurance lines of business across carriers. */
export type CanonicalLine = 'autos' | 'vida' | 'gastos_medicos' | 'hogar' | 'danos' | 'otro';

/** Canonical payment collection channel. */
export type CanonicalChannel = 'bank_debit' | 'agent_collection' | 'unknown';

/** Canonical renewal lifecycle status. */
export type CanonicalRenewalStatus =
  'renovada' | 'sin_renovacion_agil' | 'cancelada_no_renovable' | 'por_renovar' | 'otro';

/** Normalized high-level status for receipt observations. */
export type CanonicalReceiptStatus = 'pending' | 'paid' | 'cancelled';

/** ISO 4217 currency code (plus UDI for Mexican life policies). */
export type CurrencyCode = 'MXN' | 'USD' | 'UDI' | (string & {});

/** Exact monetary amount represented as signed integer centavos plus currency. */
export interface MoneyCentavos {
  readonly centavos: number;
  readonly currency: CurrencyCode;
}

/** Discriminated result for strict single-value parsers (never guesses silently). */
export type Read<T, E extends string = string> =
  { readonly ok: true; readonly value: T } | { readonly ok: false; readonly code: E };

/** How the file format and columns were recognized. */
export type DetectionMode = 'exact' | 'fallback_needs_confirmation' | 'unrecognized';

/** Non-PII operational guardrails surfaced to callers and UI before committing data. */
export type GuardrailCode =
  | 'filtered_subset_suspected'
  | 'scientific_notation_corrupted'
  | 'empty_report'
  | 'webseal_preamble_stripped'
  | 'duplicate_folio_in_file'
  | 'header_fallback_used'
  | 'partial_row_errors';

/** Row-level validation error. Never contains raw cell values or PII. */
export interface RowError {
  readonly row: number;
  readonly column: string;
  readonly code: string;
}

/** Confidence level for a proposed header-to-field mapping. */
export type MappingConfidence = 'exact' | 'alias' | 'pattern';

/** One proposed mapping from a canonical field to an observed file header. */
export interface HeaderMappingEntry {
  readonly canonicalField: string;
  readonly matchedHeader: string;
  readonly confidence: MappingConfidence;
}

/** Proposed header mapping returned by Layer 1 / Layer 2 detection. */
export type HeaderMappingProposal = readonly HeaderMappingEntry[];

/** One normalized receipt row from a carrier Cobranza report. */
export interface CanonicalReceiptObservation {
  readonly carrier: CarrierId;
  readonly reportKind: ReceiptReportKind;
  readonly policyNumber: string;
  readonly lineOfBusiness: CanonicalLine;
  readonly rawLineOfBusiness: string;
  readonly clientName: string;
  readonly clientNameKey: string;
  readonly clientNameTokens: string;
  readonly folio: string;
  readonly status: CanonicalReceiptStatus;
  readonly rawCarrierStatus: string | null;
  readonly amountCentavos: number;
  readonly currency: CurrencyCode;
  readonly periodStart: string;
  readonly periodEnd: string;
  readonly paymentDate: string | null;
  readonly cancellationDate: string | null;
  readonly channel: CanonicalChannel;
  readonly rawChannel: string;
  readonly receiptType: string | null;
  readonly isAdditionalContribution: boolean;
  readonly sourceRowNumber: number;
  readonly rawRow: Readonly<Record<string, string>>;
  /** Carrier-specific extra columns (open key/value; `{}` when the carrier has none). */
  readonly extra: Readonly<Record<string, string>>;
}

/** One normalized renewal row from a carrier Renovaciones report. */
export interface CanonicalRenewalObservation {
  readonly carrier: CarrierId;
  readonly reportKind: 'renewals';
  readonly lineOfBusiness: CanonicalLine;
  readonly policyholderName: string;
  readonly policyholderNameKey: string;
  readonly policyholderNameTokens: string;
  readonly vehicleDescription: string | null;
  readonly lowMileageBadge: string | null;
  readonly coverageStartDate: string | null;
  readonly coverageEndDate: string;
  readonly status: CanonicalRenewalStatus;
  readonly rawCarrierStatus: string;
  readonly rejectionReason: string | null;
  readonly policyNumber: string;
  readonly policyVersion: string | null;
  readonly paymentFrequency: string | null;
  readonly channel: CanonicalChannel;
  readonly rawChannel: string;
  readonly previousPremiumCentavos: number | null;
  readonly newPremiumCentavos: number | null;
  readonly currency: CurrencyCode;
  readonly renewedPolicyNumber: string | null;
  readonly isAdditionalContribution: boolean;
  readonly sourceRowNumber: number;
  readonly rawRow: Readonly<Record<string, string>>;
  readonly extra: Readonly<Record<string, string>>;
}

/** One normalized whole-policy cancellation row (with cause) from a carrier report. */
export interface CanonicalPolicyCancellationObservation {
  readonly carrier: CarrierId;
  readonly reportKind: 'policy_cancellations';
  readonly policyNumber: string;
  readonly clientName: string;
  readonly clientNameKey: string;
  readonly cancelledOn: string;
  readonly causeCode: string | null;
  readonly causeText: string | null;
  readonly premiumCentavos: number | null;
  readonly currency: CurrencyCode;
  readonly paymentFrequency: string | null;
  readonly sourceRowNumber: number;
  readonly extra: Readonly<Record<string, string>>;
}

/** One normalized policy or endorsement row from a carrier issued-policies report. */
export interface CanonicalIssuedPolicyObservation {
  readonly carrier: CarrierId;
  readonly reportKind: 'issued_policies';
  readonly policyNumber: string;
  /** Endorsement number as written (`000000` = the base policy). */
  readonly endorsement: string;
  readonly clientName: string;
  readonly clientNameKey: string;
  readonly lineOfBusiness: CanonicalLine;
  readonly issuedOn: string;
  readonly startOn: string;
  readonly totalPremiumCentavos: number;
  readonly currency: CurrencyCode;
  readonly sourceRowNumber: number;
  readonly extra: Readonly<Record<string, string>>;
}

/** Aggregate counts for a parsed carrier file (PII-free). */
export interface ParseStats {
  readonly totalDataRows: number;
  readonly parsedRows: number;
  readonly skippedRows: number;
  readonly errorCount: number;
  readonly duplicateFolioCount: number;
}

/** Structured outcome of parsing a single carrier export file. */
export interface ParsedCarrierFileResult {
  readonly carrier: CarrierId | null;
  readonly reportKind: CarrierReportKind | null;
  readonly detectionMode: DetectionMode;
  readonly proposedMapping: HeaderMappingProposal;
  readonly headerSignature: string;
  readonly fileSha256: string;
  readonly receipts: readonly CanonicalReceiptObservation[];
  readonly renewals: readonly CanonicalRenewalObservation[];
  readonly policyCancellations: readonly CanonicalPolicyCancellationObservation[];
  readonly issuedPolicies: readonly CanonicalIssuedPolicyObservation[];
  /** Carrier-specific report id (e.g. `gnp_pendientes`); null when unrecognized. */
  readonly sourceReport: string | null;
  /** Visible insurer name from the registry (e.g. `GNP`); null when unrecognized. */
  readonly insurerLabel: string | null;
  readonly rowErrors: readonly RowError[];
  readonly guardrails: readonly GuardrailCode[];
  readonly stats: ParseStats;
  /** Day the file itself was generated for (`YYYY-MM-DD`); null when the carrier file has none. */
  readonly sourceAsOf: string | null;
  readonly fileError?: string;
}

/** Optional caller hints or user-confirmed fallback mapping. */
export interface ParseFileOptions {
  readonly fileName?: string;
  readonly carrierHint?: CarrierId;
  readonly confirmedMapping?: Readonly<Record<string, string>>;
  readonly confirmedReportKind?: CarrierReportKind;
}
