// Single entry point: read the file by its content, detect which carrier report it is
// over the registry, then run that report's parser. No carrier names live here.
import { parseCsv } from './core/csv.ts';
import { sha256Hex } from './core/hash.ts';
import { readXlsTable } from './core/read-xls.ts';
import { readXlsxTable } from './core/read-xlsx.ts';
import { buildMappingFromConfirmed, resolveColumnIndices, type Table } from './core/table.ts';
import { computeHeaderSignature, detectCarrierReport, type DetectionResult } from './detect.ts';
import { CARRIERS, findReport } from './registry.ts';
import { projectRows, xlsReadOptions } from './sheet-layout.ts';
import type { CarrierSpec, ReportSpec, SourceFileKind } from './spec.ts';
import type {
  CarrierId,
  CarrierReportKind,
  GuardrailCode,
  HeaderMappingProposal,
  ParseFileOptions,
  ParsedCarrierFileResult,
  ParseStats,
} from './types.ts';

const SAMPLE_ROW_LIMIT = 25;

interface ReadTable {
  readonly table: Table;
  readonly fileKind: SourceFileKind;
  readonly fileSha256: string;
  readonly baseGuardrails: readonly GuardrailCode[];
  /** Whole sheet text (`.xls` only), for reports that read an as-of day from it. */
  readonly sheetGrid?: readonly (readonly string[])[];
}

interface ParsePlan {
  readonly carrier: CarrierSpec;
  readonly report: ReportSpec;
  readonly mapping: HeaderMappingProposal;
  readonly usedFallback: boolean;
}

function emptyStats(totalDataRows = 0): ParseStats {
  return { totalDataRows, parsedRows: 0, skippedRows: 0, errorCount: 0, duplicateFolioCount: 0 };
}

function blankResult(fileSha256: string): ParsedCarrierFileResult {
  return {
    carrier: null,
    reportKind: null,
    sourceReport: null,
    insurerLabel: null,
    detectionMode: 'unrecognized',
    proposedMapping: [],
    headerSignature: '',
    fileSha256,
    receipts: [],
    renewals: [],
    policyCancellations: [],
    issuedPolicies: [],
    rowErrors: [],
    guardrails: [],
    stats: emptyStats(0),
    sourceAsOf: null,
  };
}

function fileErrorResult(fileSha256: string, fileError: string): ParsedCarrierFileResult {
  return { ...blankResult(fileSha256), fileError };
}

interface FoundReport {
  readonly carrier: CarrierSpec;
  readonly report: ReportSpec;
}

/** Report the user confirmed a column mapping for: the detected one if it matches, else the first fit. */
function findConfirmedReport(
  detected: FoundReport | null,
  kind: CarrierReportKind,
  scope: { readonly fileKind: SourceFileKind; readonly carrierHint: CarrierId | undefined },
): FoundReport | null {
  if (detected?.report.kind === kind) return detected;
  for (const carrier of CARRIERS) {
    if (scope.carrierHint !== undefined && carrier.id !== scope.carrierHint) continue;
    const report = carrier.reports.find((r) => r.kind === kind && r.files.includes(scope.fileKind));
    if (report !== undefined) return { carrier, report };
  }
  return null;
}

function resolvePlan(
  detection: DetectionResult,
  fileKind: SourceFileKind,
  options: ParseFileOptions | undefined,
): ParsePlan | null {
  const detected =
    detection.carrier !== null && detection.sourceReport !== null
      ? findReport(CARRIERS, detection.carrier, detection.sourceReport)
      : null;

  if (options?.confirmedMapping !== undefined && options.confirmedReportKind !== undefined) {
    const confirmed = findConfirmedReport(detected, options.confirmedReportKind, {
      fileKind,
      carrierHint: options.carrierHint,
    });
    if (confirmed === null) return null;
    return {
      ...confirmed,
      mapping: buildMappingFromConfirmed(options.confirmedMapping),
      usedFallback: detection.detectionMode !== 'exact',
    };
  }
  if (detection.detectionMode === 'exact' && detected !== null) {
    return { ...detected, mapping: detection.proposedMapping, usedFallback: false };
  }
  return null;
}

function haltResult(read: ReadTable, detection: DetectionResult): ParsedCarrierFileResult {
  const guardrails: GuardrailCode[] = [...read.baseGuardrails];
  if (detection.detectionMode === 'fallback_needs_confirmation') {
    guardrails.push('header_fallback_used');
  }
  if (read.table.rows.length === 0) guardrails.push('empty_report');
  return {
    ...blankResult(read.fileSha256),
    carrier: detection.carrier,
    reportKind: detection.reportKind,
    sourceReport: detection.sourceReport,
    insurerLabel: CARRIERS.find((c) => c.id === detection.carrier)?.label ?? null,
    detectionMode: detection.detectionMode,
    proposedMapping: detection.proposedMapping,
    headerSignature: computeHeaderSignature(read.table.headers),
    guardrails,
    stats: emptyStats(read.table.rows.length),
  };
}

/** The file's own as-of day, when the report can read one from the sheet. */
function readSourceAsOf(report: ReportSpec, read: ReadTable): string | null {
  return report.sheet?.readAsOf?.(read.sheetGrid ?? []) ?? null;
}

function parseReadTable(
  read: ReadTable,
  options: ParseFileOptions | undefined,
): ParsedCarrierFileResult {
  const { table, fileKind } = read;
  const detection = detectCarrierReport({
    headers: table.headers,
    // `.xls` rows keep raw column positions, so they cannot be matched against compact headers.
    sampleRows:
      fileKind === 'xls' ? [] : table.rows.slice(0, SAMPLE_ROW_LIMIT).map((r) => r.values),
    fileKind,
    ...(options?.carrierHint !== undefined ? { carrierHint: options.carrierHint } : {}),
  });

  const plan = resolvePlan(detection, fileKind, options);
  if (plan === null) return haltResult(read, detection);

  const indices = resolveColumnIndices(table.headers, plan.mapping);
  const rows = projectRows(plan.report, table.rows);
  const sourceAsOf = readSourceAsOf(plan.report, read);
  const out = plan.report.parse({ headers: table.headers, rows, indices, sourceAsOf });

  const guardrails: GuardrailCode[] = [...read.baseGuardrails];
  if (plan.usedFallback) guardrails.push('header_fallback_used');
  if (table.rows.length === 0) guardrails.push('empty_report');
  guardrails.push(...out.guardrails);

  return {
    carrier: plan.carrier.id,
    reportKind: plan.report.kind,
    sourceReport: plan.report.sourceReport,
    insurerLabel: plan.carrier.label,
    detectionMode: 'exact',
    proposedMapping: plan.mapping,
    headerSignature: computeHeaderSignature(table.headers),
    fileSha256: read.fileSha256,
    receipts: out.receipts,
    renewals: out.renewals,
    policyCancellations: out.policyCancellations,
    issuedPolicies: out.issuedPolicies,
    rowErrors: out.rowErrors,
    guardrails,
    stats: {
      totalDataRows: table.rows.length,
      parsedRows:
        out.receipts.length +
        out.renewals.length +
        out.policyCancellations.length +
        out.issuedPolicies.length,
      skippedRows: out.skippedRows,
      errorCount: out.rowErrors.length,
      duplicateFolioCount: out.duplicateFolioCount,
    },
    sourceAsOf,
  };
}

/** Parses a CSV export (text or bytes). */
export function parseCsvFile(
  input: Uint8Array | string,
  options?: ParseFileOptions,
): ParsedCarrierFileResult {
  const fileSha256 = sha256Hex(input);
  const csv = parseCsv(input);
  if (!csv.ok) return fileErrorResult(fileSha256, csv.code);
  return parseReadTable(
    {
      table: { headers: csv.headers, rows: csv.rows },
      fileKind: 'csv',
      fileSha256,
      baseGuardrails: csv.websealPreambleStripped ? ['webseal_preamble_stripped'] : [],
    },
    options,
  );
}

/** Parses an `.xlsx` workbook (first worksheet). */
export async function parseXlsxFile(
  input: Uint8Array,
  options?: ParseFileOptions,
): Promise<ParsedCarrierFileResult> {
  const fileSha256 = sha256Hex(input);
  const loaded = await readXlsxTable(input);
  if (!loaded.ok) return fileErrorResult(fileSha256, loaded.code);
  return parseReadTable(
    { table: loaded.table, fileKind: 'xlsx', fileSha256, baseGuardrails: [] },
    options,
  );
}

/** Parses a legacy `.xls` workbook (first sheet with data). */
export function parseXlsFile(
  input: Uint8Array,
  options?: ParseFileOptions,
): ParsedCarrierFileResult {
  const fileSha256 = sha256Hex(input);
  const loaded = readXlsTable(input, xlsReadOptions(CARRIERS));
  if (!loaded.ok) return fileErrorResult(fileSha256, loaded.code);
  return parseReadTable(
    {
      table: loaded.table,
      fileKind: 'xls',
      fileSha256,
      baseGuardrails: [],
      sheetGrid: loaded.grid,
    },
    options,
  );
}

function startsWith(bytes: Uint8Array, magic: readonly number[]): boolean {
  return bytes.byteLength >= magic.length && magic.every((b, i) => bytes[i] === b);
}

const ZIP_MAGIC = [0x50, 0x4b, 0x03, 0x04];
const OLE2_MAGIC = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];

/**
 * Parses any supported carrier export. The reader is chosen from the file bytes
 * (zip → xlsx, OLE2 → legacy xls, otherwise CSV), never from the name or extension.
 */
export async function parseCarrierFile(
  input: Uint8Array | string,
  options?: ParseFileOptions,
): Promise<ParsedCarrierFileResult> {
  if (typeof input === 'string') return parseCsvFile(input, options);
  if (startsWith(input, ZIP_MAGIC)) return parseXlsxFile(input, options);
  if (startsWith(input, OLE2_MAGIC)) return parseXlsFile(input, options);
  return parseCsvFile(input, options);
}
