// Contracts a carrier writes to plug into the importer: one CarrierSpec per insurer,
// one ReportSpec per downloadable report. The core never names an insurer.
import type { TableRow } from './core/table.ts';
import type {
  CanonicalIssuedPolicyObservation,
  CanonicalPolicyCancellationObservation,
  CanonicalReceiptObservation,
  CanonicalRenewalObservation,
  CarrierId,
  CarrierReportKind,
  GuardrailCode,
  RowError,
} from './types.ts';

/** File formats a report can come in; the reader is picked from file content, not the name. */
export type SourceFileKind = 'csv' | 'xlsx' | 'xls';

/** One expected column: exact header, accepted aliases and an optional cell-value check. */
export interface FieldSpec {
  readonly canonicalField: string;
  readonly exactHeader: string;
  readonly aliases: readonly string[];
  readonly critical: boolean;
  /** Cell-value check used to propose a column whose header was renamed. */
  readonly matches?: (value: string) => boolean;
}

/** Table handed to a report parser, with canonical field -> column index already resolved. */
export interface ReportParseInput {
  readonly headers: readonly string[];
  readonly rows: readonly TableRow[];
  readonly indices: ReadonlyMap<string, number>;
  /** Day the file says it was generated for (`YYYY-MM-DD`); null when it does not say. */
  readonly sourceAsOf: string | null;
}

/** Rows and file-level findings produced by one report parser. */
export interface ReportParseOutput {
  readonly receipts: readonly CanonicalReceiptObservation[];
  readonly renewals: readonly CanonicalRenewalObservation[];
  readonly policyCancellations: readonly CanonicalPolicyCancellationObservation[];
  readonly issuedPolicies: readonly CanonicalIssuedPolicyObservation[];
  readonly rowErrors: readonly RowError[];
  /** Report-specific guardrails, appended after the generic ones. */
  readonly guardrails: readonly GuardrailCode[];
  readonly skippedRows: number;
  readonly duplicateFolioCount: number;
}

/** Where a `.xls` report keeps its header and data: merged cells put them in different columns. */
export interface SheetLayout {
  /** Normalized first cell of the header block's first line (skips the preamble above it). */
  readonly headerStart: string;
  /** Normalized prefixes of footer rows; reading stops at the first one. */
  readonly endMarkers: readonly string[];
  /**
   * Data column of each field, in `fields` order. Rows are projected onto these columns before
   * parsing; omit it when the parser reads the raw columns itself.
   */
  readonly dataColumns?: readonly number[];
  /** Reads the file's own as-of day (`YYYY-MM-DD`) from the whole sheet, footer included. */
  readonly readAsOf?: (grid: readonly (readonly string[])[]) => string | null;
}

export interface ReportSpec {
  readonly kind: CarrierReportKind;
  /** Carrier-specific report id, unique inside the carrier (informational, stored on the upload). */
  readonly sourceReport: string;
  /** Name shown to the agent in messages. */
  readonly title: string;
  /** Where to download it in the carrier portal. */
  readonly screen: string;
  /** Part of the minimum recommended set of reports. */
  readonly recommended: boolean;
  readonly files: readonly SourceFileKind[];
  /** Expected columns in file order; the exact header sequence is the report fingerprint. */
  readonly fields: readonly FieldSpec[];
  /** Only for `.xls` reports. */
  readonly sheet?: SheetLayout;
  /** Reads the export day when the carrier provides it outside the report rows. */
  readonly readExportAsOf?: (metadata: {
    readonly fileName: string | undefined;
    readonly workbookCreatedAt: Date | null;
  }) => string | null;
  parse(input: ReportParseInput): ReportParseOutput;
}

export interface CarrierSpec {
  readonly id: CarrierId;
  /** Visible insurer name. */
  readonly label: string;
  /** Alternative spellings of the insurer name (compared without accents/case). */
  readonly aliases: readonly string[];
  /**
   * The carrier's reports say how each receipt is paid (bank debit or agent). When false, every
   * receipt has an `unknown` channel and a pending one is the agent's to collect.
   */
  readonly reportsChannel: boolean;
  readonly reports: readonly ReportSpec[];
}
