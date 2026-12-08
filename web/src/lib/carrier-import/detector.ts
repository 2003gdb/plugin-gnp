// Two-layer carrier report detector:
// Layer 1: exact normalized header sequence match.
// Layer 2: alias + cell-value pattern proposal requiring explicit user confirmation.
import type {
  CarrierId,
  CarrierReportKind,
  DetectionMode,
  HeaderMappingEntry,
  HeaderMappingProposal,
  MappingConfidence,
} from './types.ts';
import {
  isScientificNotation,
  normalizeHeaderKey,
  parseCalendarDate,
  parseGnpFolio,
  parseGnpPolicyNumber,
  parseMoneyCentavos,
} from './values.ts';

export type SourceFileKind = 'csv' | 'xlsx';

type PatternKind = 'policy14' | 'folio12' | 'money' | 'date';

interface FieldSpec {
  readonly canonicalField: string;
  readonly exactHeader: string;
  readonly aliases: readonly string[];
  readonly critical: boolean;
  readonly pattern?: PatternKind;
}

interface ReportSchema {
  readonly carrier: CarrierId;
  readonly reportKind: CarrierReportKind;
  readonly fileKind: SourceFileKind;
  readonly fields: readonly FieldSpec[];
}

export interface DetectCarrierReportParams {
  readonly headers: readonly string[];
  readonly sampleRows: readonly (readonly string[])[];
  readonly fileKind?: SourceFileKind;
  readonly carrierHint?: CarrierId;
}

export interface DetectionResult {
  readonly carrier: CarrierId | null;
  readonly reportKind: CarrierReportKind | null;
  readonly detectionMode: DetectionMode;
  readonly proposedMapping: HeaderMappingProposal;
  readonly headerSignature: string;
}

const COBRANZA_SHARED_PREFIX: readonly FieldSpec[] = [
  {
    canonicalField: 'policyNumber',
    exactHeader: 'NO. DE POLIZA',
    aliases: [
      'NO DE POLIZA',
      'NO. POLIZA',
      'NO POLIZA',
      'NUMERO DE POLIZA',
      'NUM. POLIZA',
      'POLIZA',
    ],
    critical: true,
    pattern: 'policy14',
  },
  {
    canonicalField: 'lineOfBusiness',
    exactHeader: 'RAMO',
    aliases: ['LINEA', 'LINEA DE NEGOCIO', 'PRODUCTO'],
    critical: false,
  },
  {
    canonicalField: 'clientName',
    exactHeader: 'NOMBRE DE CLIENTE',
    aliases: ['NOMBRE DEL CLIENTE', 'CLIENTE', 'ASEGURADO', 'CONTRATANTE'],
    critical: true,
  },
  {
    canonicalField: 'folio',
    exactHeader: 'NO. DE RECIBO/ FOLIO',
    aliases: [
      'NO. DE RECIBO / FOLIO',
      'NO DE RECIBO/ FOLIO',
      'NO. DE RECIBO',
      'RECIBO/FOLIO',
      'FOLIO',
      'FOLIO DE RECIBO',
      'RECIBO',
    ],
    critical: true,
    pattern: 'folio12',
  },
];

const COBRANZA_SHARED_MIDDLE: readonly FieldSpec[] = [
  {
    canonicalField: 'amount',
    exactHeader: 'MONTO',
    aliases: ['IMPORTE', 'PRIMA', 'TOTAL', 'MONTO TOTAL', 'IMPORTE TOTAL'],
    critical: true,
    pattern: 'money',
  },
  {
    canonicalField: 'periodStart',
    exactHeader: 'PERIODO DESDE',
    aliases: ['DESDE', 'INICIO PERIODO', 'VIGENCIA DESDE'],
    critical: false,
    pattern: 'date',
  },
  {
    canonicalField: 'periodEnd',
    exactHeader: 'PERIODO HASTA',
    aliases: ['HASTA', 'FIN PERIODO', 'VIGENCIA HASTA'],
    critical: false,
    pattern: 'date',
  },
  {
    canonicalField: 'channel',
    exactHeader: 'CONDUCTO',
    aliases: ['CONDUCTO DE PAGO', 'CONDUCTO DE COBRO', 'MEDIO DE COBRO'],
    critical: false,
  },
];

const RECEIPT_TYPE_FIELD: FieldSpec = {
  canonicalField: 'receiptType',
  exactHeader: 'TIPO DE RECIBO',
  aliases: ['TIPO RECIBO', 'TIPO'],
  critical: false,
};

const GNP_SCHEMAS: readonly ReportSchema[] = [
  {
    carrier: 'gnp',
    reportKind: 'pending_receipts',
    fileKind: 'csv',
    fields: [
      ...COBRANZA_SHARED_PREFIX,
      {
        canonicalField: 'rawStatus',
        exactHeader: 'ESTATUS DEL RECIBO',
        aliases: ['ESTATUS RECIBO', 'ESTATUS', 'ESTADO DEL RECIBO', 'ESTADO'],
        critical: true,
      },
      ...COBRANZA_SHARED_MIDDLE,
      RECEIPT_TYPE_FIELD,
    ],
  },
  {
    carrier: 'gnp',
    reportKind: 'paid_receipts',
    fileKind: 'csv',
    fields: [
      ...COBRANZA_SHARED_PREFIX,
      {
        canonicalField: 'paymentDate',
        exactHeader: 'FECHA DE PAGO',
        aliases: ['FECHA PAGO', 'F. PAGO', 'PAGADO EL'],
        critical: true,
        pattern: 'date',
      },
      ...COBRANZA_SHARED_MIDDLE,
      RECEIPT_TYPE_FIELD,
    ],
  },
  {
    carrier: 'gnp',
    reportKind: 'cancelled_receipts',
    fileKind: 'csv',
    fields: [
      ...COBRANZA_SHARED_PREFIX,
      {
        canonicalField: 'cancellationDate',
        exactHeader: 'FECHA DE CANCELACION',
        aliases: ['FECHA CANCELACION', 'F. CANCELACION', 'CANCELADO EL'],
        critical: true,
        pattern: 'date',
      },
      ...COBRANZA_SHARED_MIDDLE,
    ],
  },
  {
    carrier: 'gnp',
    reportKind: 'renewals',
    fileKind: 'xlsx',
    fields: [
      {
        canonicalField: 'policyholderName',
        exactHeader: 'CONTRATANTE',
        aliases: ['NOMBRE CONTRATANTE', 'CLIENTE', 'ASEGURADO'],
        critical: true,
      },
      {
        canonicalField: 'vehicleDescription',
        exactHeader: 'DESCRIPCION',
        aliases: ['VEHICULO', 'DESCRIPCION VEHICULO', 'BIEN ASEGURADO'],
        critical: false,
      },
      {
        canonicalField: 'lowMileageBadge',
        exactHeader: 'DISTINTIVO BAJO KILOMETRAJE',
        aliases: ['BAJO KILOMETRAJE'],
        critical: false,
      },
      {
        canonicalField: 'coverageEndDate',
        exactHeader: 'FIN DE VIGENCIA',
        aliases: ['FIN VIGENCIA', 'VIGENCIA FIN'],
        critical: true,
        pattern: 'date',
      },
      {
        canonicalField: 'rawStatus',
        exactHeader: 'ESTATUS',
        aliases: ['ESTADO', 'ESTATUS RENOVACION'],
        critical: true,
      },
      {
        canonicalField: 'rejectionReason',
        exactHeader: 'MOTIVO RECHAZO',
        aliases: ['MOTIVO DE RECHAZO', 'RAZON RECHAZO'],
        critical: false,
      },
      {
        canonicalField: 'coverageStartDate',
        exactHeader: 'INICIO DE VIGENCIA',
        aliases: ['INICIO VIGENCIA', 'VIGENCIA INICIO'],
        critical: true,
        pattern: 'date',
      },
      {
        canonicalField: 'policyNumber',
        exactHeader: 'NO. POLIZA',
        aliases: ['NO POLIZA', 'NO. DE POLIZA', 'NUMERO DE POLIZA', 'POLIZA'],
        critical: true,
        pattern: 'policy14',
      },
      {
        canonicalField: 'policyVersion',
        exactHeader: 'VERSION POLIZA',
        aliases: ['VERSION DE POLIZA', 'VERSION'],
        critical: false,
      },
      {
        canonicalField: 'paymentFrequency',
        exactHeader: 'FORMA DE PAGO',
        aliases: ['PERIODICIDAD', 'FRECUENCIA DE PAGO'],
        critical: false,
      },
      {
        canonicalField: 'channel',
        exactHeader: 'CONDUCTO DE PAGO',
        aliases: ['CONDUCTO', 'CONDUCTO DE COBRO'],
        critical: false,
      },
      {
        canonicalField: 'previousPremium',
        exactHeader: 'PRIMA ANTERIOR',
        aliases: ['PRIMA PREVIA'],
        critical: false,
        pattern: 'money',
      },
      {
        canonicalField: 'newPremium',
        exactHeader: 'PRIMA NUEVA',
        aliases: ['PRIMA RENOVACION', 'PRIMA TOTAL'],
        critical: false,
        pattern: 'money',
      },
      {
        canonicalField: 'renewedPolicyNumber',
        exactHeader: 'POLIZA RENOVADA',
        aliases: ['NO. POLIZA RENOVADA', 'NUEVA POLIZA'],
        critical: false,
        pattern: 'policy14',
      },
    ],
  },
];

const PATTERN_MATCH_RATIO = 0.6;
const MIN_FALLBACK_COVERAGE = 0.7;

/** Computes a deterministic, PII-free signature string for a file's normalized column headers. */
export function computeHeaderSignature(headers: readonly string[]): string {
  return headers.map(normalizeHeaderKey).join('|');
}

function candidateSchemas(
  fileKind: SourceFileKind | undefined,
  carrierHint: CarrierId | undefined,
): readonly ReportSchema[] {
  return GNP_SCHEMAS.filter((schema) => {
    if (fileKind !== undefined && schema.fileKind !== fileKind) return false;
    if (carrierHint !== undefined && schema.carrier !== carrierHint) return false;
    return true;
  });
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

function matchesPatternValue(value: string, kind: PatternKind): boolean {
  switch (kind) {
    case 'policy14':
      return parseGnpPolicyNumber(value).ok || isScientificNotation(value);
    case 'folio12':
      return parseGnpFolio(value).ok || isScientificNotation(value);
    case 'money':
      return parseMoneyCentavos(value).ok && (/[$.,]/u.test(value) || /^\s*-?\d+/u.test(value));
    case 'date':
      return parseCalendarDate(value).ok;
  }
}

function columnMatchesPattern(
  columnIndex: number,
  sampleRows: readonly (readonly string[])[],
  kind: PatternKind,
): boolean {
  const nonEmpty: string[] = [];
  for (const row of sampleRows) {
    const cell = (row[columnIndex] ?? '').trim();
    if (cell !== '') nonEmpty.push(cell);
  }
  if (nonEmpty.length === 0) return false;
  const matched = nonEmpty.filter((v) => matchesPatternValue(v, kind)).length;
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
  if (field.pattern === undefined || sampleRows.length === 0) return null;
  const matches: number[] = [];
  for (let i = 0; i < columnCount; i += 1) {
    if (!usedIndices.has(i) && columnMatchesPattern(i, sampleRows, field.pattern)) {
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
 * Detects carrier and report kind from observed file headers and sample data rows.
 * Layer 1 requires exact normalized header match; Layer 2 proposes alias/pattern mappings
 * with `fallback_needs_confirmation` so columns are never guessed silently.
 */
export function detectCarrierReport(params: DetectCarrierReportParams): DetectionResult {
  const { headers, sampleRows, fileKind, carrierHint } = params;
  const headerSignature = computeHeaderSignature(headers);
  if (headers.length === 0) {
    return {
      carrier: null,
      reportKind: null,
      detectionMode: 'unrecognized',
      proposedMapping: [],
      headerSignature,
    };
  }

  const normHeaders = headers.map(normalizeHeaderKey);
  const schemas = candidateSchemas(fileKind, carrierHint);

  for (const schema of schemas) {
    const exact = tryExactMatch(schema, headers, normHeaders);
    if (exact !== null) {
      return {
        carrier: schema.carrier,
        reportKind: schema.reportKind,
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
      reportKind: best.schema.reportKind,
      detectionMode: 'fallback_needs_confirmation',
      proposedMapping: best.mapping,
      headerSignature,
    };
  }

  return {
    carrier: null,
    reportKind: null,
    detectionMode: 'unrecognized',
    proposedMapping: [],
    headerSignature,
  };
}
