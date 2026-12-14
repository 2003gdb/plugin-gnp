// Two-layer carrier report detector, driven entirely by the registry's report specs:
// Layer 1: exact normalized header sequence match.
// Layer 2: alias + cell-value pattern proposal requiring explicit user confirmation.
import { normalizeHeaderKey } from './core/values.ts';
import { CARRIERS } from './registry.ts';
import type { CarrierSpec, FieldSpec, ReportSpec, SourceFileKind } from './spec.ts';
import type {
  CarrierId,
  CarrierReportKind,
  DetectionMode,
  HeaderMappingEntry,
  HeaderMappingProposal,
  MappingConfidence,
} from './types.ts';

export type { SourceFileKind } from './spec.ts';

/** One report of one carrier, as a detection candidate. */
interface ReportSchema {
  readonly carrier: CarrierId;
  readonly report: ReportSpec;
  readonly fields: readonly FieldSpec[];
}

export interface DetectCarrierReportParams {
  readonly headers: readonly string[];
  readonly sampleRows: readonly (readonly string[])[];
  readonly fileKind?: SourceFileKind;
  readonly carrierHint?: CarrierId;
  /** Carriers to test; defaults to the registry. */
  readonly carriers?: readonly CarrierSpec[];
}

export interface DetectionResult {
  readonly carrier: CarrierId | null;
  readonly reportKind: CarrierReportKind | null;
  readonly sourceReport: string | null;
  readonly detectionMode: DetectionMode;
  readonly proposedMapping: HeaderMappingProposal;
  readonly headerSignature: string;
}

const PATTERN_MATCH_RATIO = 0.6;
const MIN_FALLBACK_COVERAGE = 0.7;

/** Computes a deterministic, PII-free signature string for a file's normalized column headers. */
export function computeHeaderSignature(headers: readonly string[]): string {
  return headers.map(normalizeHeaderKey).join('|');
}

function candidateSchemas(
  carriers: readonly CarrierSpec[],
  fileKind: SourceFileKind | undefined,
  carrierHint: CarrierId | undefined,
): readonly ReportSchema[] {
  return carriers
    .filter((carrier) => carrierHint === undefined || carrier.id === carrierHint)
    .flatMap((carrier) =>
      carrier.reports
        .filter((report) => fileKind === undefined || report.files.includes(fileKind))
        .map((report) => ({ carrier: carrier.id, report, fields: report.fields })),
    );
}

function tryExactMatch(
  schema: ReportSchema,
  headers: readonly string[],
  normHeaders: readonly string[],
): HeaderMappingProposal | null {
  if (headers.length !== schema.fields.length) return null;
  const mapping: HeaderMappingEntry[] = [];
  for (let i = 0; i < schema.fields.length; i += 1) {
    const field = schema.fields[i];
    const header = headers[i];
    const norm = normHeaders[i];
    if (field === undefined || header === undefined || norm !== field.exactHeader) return null;
    mapping.push({
      canonicalField: field.canonicalField,
      matchedHeader: header,
      confidence: 'exact',
    });
  }
  return mapping;
}

function columnMatchesPattern(
  columnIndex: number,
  sampleRows: readonly (readonly string[])[],
  matches: (value: string) => boolean,
): boolean {
  const nonEmpty: string[] = [];
  for (const row of sampleRows) {
    const cell = (row[columnIndex] ?? '').trim();
    if (cell !== '') nonEmpty.push(cell);
  }
  if (nonEmpty.length === 0) return false;
  const matched = nonEmpty.filter(matches).length;
  return matched / nonEmpty.length >= PATTERN_MATCH_RATIO;
}

function findHeaderMatch(
  field: FieldSpec,
  normHeaders: readonly string[],
  usedIndices: ReadonlySet<number>,
): { readonly index: number; readonly confidence: MappingConfidence } | null {
  for (let i = 0; i < normHeaders.length; i += 1) {
    if (!usedIndices.has(i) && normHeaders[i] === field.exactHeader) {
      return { index: i, confidence: 'exact' };
    }
  }
  for (let i = 0; i < normHeaders.length; i += 1) {
    const h = normHeaders[i];
    if (!usedIndices.has(i) && h !== undefined && field.aliases.includes(h)) {
      return { index: i, confidence: 'alias' };
    }
  }
  return null;
}

interface PatternMatchParams {
  readonly field: FieldSpec;
  readonly columnCount: number;
  readonly sampleRows: readonly (readonly string[])[];
  readonly usedIndices: ReadonlySet<number>;
}

function findPatternMatch(params: PatternMatchParams): number | null {
  const { field, columnCount, sampleRows, usedIndices } = params;
  if (field.matches === undefined || sampleRows.length === 0) return null;
  const matches: number[] = [];
  for (let i = 0; i < columnCount; i += 1) {
    if (!usedIndices.has(i) && columnMatchesPattern(i, sampleRows, field.matches)) {
      matches.push(i);
    }
  }
  // Only propose pattern match when uniquely identifiable among remaining columns.
  return matches.length === 1 ? (matches[0] ?? null) : null;
}

interface FallbackScore {
  readonly schema: ReportSchema;
  readonly mapping: HeaderMappingProposal;
  readonly ratio: number;
  readonly exactCount: number;
}

interface FallbackInput {
  readonly schema: ReportSchema;
  readonly headers: readonly string[];
  readonly normHeaders: readonly string[];
  readonly sampleRows: readonly (readonly string[])[];
}

function collectFallbackMatches(input: FallbackInput): ReadonlyMap<string, HeaderMappingEntry> {
  const { schema, headers, normHeaders, sampleRows } = input;
  const used = new Set<number>();
  const matched = new Map<string, HeaderMappingEntry>();

  for (const field of schema.fields) {
    const hit = findHeaderMatch(field, normHeaders, used);
    if (hit !== null) {
      used.add(hit.index);
      matched.set(field.canonicalField, {
        canonicalField: field.canonicalField,
        matchedHeader: headers[hit.index] ?? '',
        confidence: hit.confidence,
      });
    }
  }

  for (const field of schema.fields) {
    if (matched.has(field.canonicalField)) continue;
    const colIndex = findPatternMatch({
      field,
      columnCount: headers.length,
      sampleRows,
      usedIndices: used,
    });
    if (colIndex !== null) {
      used.add(colIndex);
      matched.set(field.canonicalField, {
        canonicalField: field.canonicalField,
        matchedHeader: headers[colIndex] ?? '',
        confidence: 'pattern',
      });
    }
  }

  return matched;
}

function scoreSchemaFallback(input: FallbackInput): FallbackScore | null {
  const { schema } = input;
  const matched = collectFallbackMatches(input);

  const allCriticalMatched = schema.fields
    .filter((f) => f.critical)
    .every((f) => matched.has(f.canonicalField));
  if (!allCriticalMatched) return null;

  const ratio = matched.size / schema.fields.length;
  if (ratio < MIN_FALLBACK_COVERAGE) return null;

  const orderedMapping: HeaderMappingEntry[] = [];
  let exactCount = 0;
  for (const field of schema.fields) {
    const entry = matched.get(field.canonicalField);
    if (entry !== undefined) {
      orderedMapping.push(entry);
      if (entry.confidence === 'exact') exactCount += 1;
    }
  }

  return { schema, mapping: orderedMapping, ratio, exactCount };
}

function isBetterFallback(candidate: FallbackScore, current: FallbackScore | null): boolean {
  if (current === null) return true;
  if (candidate.ratio !== current.ratio) return candidate.ratio > current.ratio;
  return candidate.exactCount > current.exactCount;
}

function findBestFallback(
  schemas: readonly ReportSchema[],
  params: {
    readonly headers: readonly string[];
    readonly normHeaders: readonly string[];
    readonly sampleRows: readonly (readonly string[])[];
  },
): FallbackScore | null {
  let best: FallbackScore | null = null;
  for (const schema of schemas) {
    const scored = scoreSchemaFallback({ schema, ...params });
    if (scored !== null && isBetterFallback(scored, best)) {
      best = scored;
    }
  }
  return best;
}

/**
 * Detects carrier and report from observed file headers and sample data rows.
 * Layer 1 requires exact normalized header match; Layer 2 proposes alias/pattern mappings
 * with `fallback_needs_confirmation` so columns are never guessed silently.
 */
export function detectCarrierReport(params: DetectCarrierReportParams): DetectionResult {
  const { headers, sampleRows, fileKind, carrierHint, carriers = CARRIERS } = params;
  const headerSignature = computeHeaderSignature(headers);
  if (headers.length === 0) {
    return {
      carrier: null,
      reportKind: null,
      sourceReport: null,
      detectionMode: 'unrecognized',
      proposedMapping: [],
      headerSignature,
    };
  }

  const normHeaders = headers.map(normalizeHeaderKey);
  const schemas = candidateSchemas(carriers, fileKind, carrierHint);

  for (const schema of schemas) {
    const exact = tryExactMatch(schema, headers, normHeaders);
    if (exact !== null) {
      return {
        carrier: schema.carrier,
        reportKind: schema.report.kind,
        sourceReport: schema.report.sourceReport,
        detectionMode: 'exact',
        proposedMapping: exact,
        headerSignature,
      };
    }
  }

  const best = findBestFallback(schemas, { headers, normHeaders, sampleRows });
  if (best !== null) {
    return {
      carrier: best.schema.carrier,
      reportKind: best.schema.report.kind,
      sourceReport: best.schema.report.sourceReport,
      detectionMode: 'fallback_needs_confirmation',
      proposedMapping: best.mapping,
      headerSignature,
    };
  }

  return {
    carrier: null,
    reportKind: null,
    sourceReport: null,
    detectionMode: 'unrecognized',
    proposedMapping: [],
    headerSignature,
  };
}
