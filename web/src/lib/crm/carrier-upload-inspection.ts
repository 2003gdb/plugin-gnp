// PII-free, per-file inspection shown to the agent before saving. All insurer and report names
// come from the carrier registry; nothing here names an insurer.
import { CARRIERS, findReport } from '@/lib/carrier-import/registry';
import type {
  CarrierId,
  CarrierReportKind,
  DetectionMode,
  GuardrailCode,
  HeaderMappingProposal,
  ParseStats,
} from '@/lib/carrier-import/types';
import { hasRepeatedRenewal, type ParsedUploadedFile } from './carrier-upload-payload';

export interface RecommendedReport {
  readonly sourceReport: string;
  readonly title: string;
  readonly screen: string;
}

export interface FileInspectionSummary {
  readonly fileName: string;
  readonly carrier: CarrierId | null;
  readonly carrierLabel: string | null;
  readonly sourceReport: string | null;
  readonly reportTitle: string | null;
  /** Recommended reports of the detected carrier, to tell the agent what else to upload. */
  readonly recommended: readonly RecommendedReport[];
  readonly reportKind: CarrierReportKind | null;
  readonly detectionMode: DetectionMode;
  readonly guardrails: readonly GuardrailCode[];
  readonly proposedMapping: HeaderMappingProposal;
  readonly stats: ParseStats;
  readonly rowErrorCount: number;
  readonly fileError?: string | undefined;
  readonly guidance: readonly string[];
}

const GUARDRAIL_GUIDANCE: Readonly<Record<GuardrailCode, string>> = {
  scientific_notation_corrupted:
    'Este archivo fue re-guardado en Excel y corrompió los números de póliza o folio (notación científica). Descárgalo directo del portal de la aseguradora sin abrirlo ni guardarlo en Excel.',
  empty_report:
    'El archivo no contiene filas con datos válidos. Verifica que descargaste el reporte con registros.',
  filtered_subset_suspected:
    'Este archivo parece incluir solo un subconjunto filtrado de recibos. Confirma si deseas importarlo así o descarga el reporte completo sin filtros.',
  header_fallback_used:
    'Algunas columnas cambiaron de nombre respecto al formato estándar. Revisa el mapeo propuesto antes de confirmar.',
  webseal_preamble_stripped:
    'Se ignoró el encabezado técnico inicial del portal antes de los títulos.',
  duplicate_folio_in_file:
    'El reporte tiene folios repetidos. Revisa el archivo de origen antes de continuar.',
  partial_row_errors:
    'Algunas filas tenían formato incompleto y se omitieron; el resto del archivo se leyó correctamente.',
};

const FILE_ERROR_GUIDANCE: Readonly<Record<string, string>> = {
  file_too_large: 'El archivo es demasiado grande.',
  empty_file: 'El archivo está vacío.',
  too_many_rows: 'El archivo tiene demasiadas filas.',
  invalid_xlsx: 'No pudimos leer el archivo de Excel. Descárgalo de nuevo del portal.',
  xls_unreadable: 'No pudimos leer el archivo de Excel. Descárgalo de nuevo del portal.',
  missing_worksheet: 'El libro de Excel no tiene ninguna hoja legible.',
  header_not_found: 'No encontramos los encabezados esperados en este archivo.',
};

/** "No reconocimos *a.xls*. Sube uno de: GNP · A, B / Quálitas · C, D" from the registry. */
export function unrecognizedMessage(fileName: string): string {
  const sets = CARRIERS.map((carrier) => {
    const titles = carrier.reports.filter((r) => r.recommended).map((r) => r.title);
    return `${carrier.label} · ${titles.join(', ')}`;
  });
  return `No reconocimos *${fileName}*. Sube uno de: ${sets.join(' / ')}`;
}

function recommendedFor(carrier: CarrierId | null): readonly RecommendedReport[] {
  const spec = CARRIERS.find((c) => c.id === carrier);
  if (spec === undefined) return [];
  return spec.reports
    .filter((r) => r.recommended)
    .map(({ sourceReport, title, screen }) => ({ sourceReport, title, screen }));
}

function guidanceFor({ fileName, parsed }: ParsedUploadedFile): string[] {
  const guidance: string[] = [];
  if (parsed.fileError !== undefined) {
    guidance.push(
      FILE_ERROR_GUIDANCE[parsed.fileError] ??
        'No pudimos leer este archivo. Descárgalo de nuevo del portal.',
    );
  } else if (parsed.detectionMode === 'unrecognized') {
    // Row checks mean nothing for a file we could not read as a known report.
    return [unrecognizedMessage(fileName)];
  }
  for (const code of parsed.guardrails) guidance.push(GUARDRAIL_GUIDANCE[code]);
  if (hasRepeatedRenewal(parsed)) {
    guidance.push(
      'El reporte tiene más de una renovación para la misma póliza. Revisa el archivo de origen.',
    );
  }
  return guidance;
}

/** Builds a strictly PII-free inspection summary for one parsed file. */
export function inspectUploadedFile(entry: ParsedUploadedFile): FileInspectionSummary {
  const { fileName, parsed } = entry;
  const found =
    parsed.carrier !== null && parsed.sourceReport !== null
      ? findReport(CARRIERS, parsed.carrier, parsed.sourceReport)
      : null;
  return {
    fileName,
    carrier: parsed.carrier,
    carrierLabel: found?.carrier.label ?? null,
    sourceReport: parsed.sourceReport,
    reportTitle: found?.report.title ?? null,
    recommended: recommendedFor(parsed.carrier),
    reportKind: parsed.reportKind,
    detectionMode: parsed.detectionMode,
    guardrails: parsed.guardrails,
    proposedMapping: parsed.proposedMapping,
    stats: parsed.stats,
    rowErrorCount: parsed.rowErrors.length,
    ...(parsed.fileError !== undefined ? { fileError: parsed.fileError } : {}),
    guidance: guidanceFor(entry),
  };
}
