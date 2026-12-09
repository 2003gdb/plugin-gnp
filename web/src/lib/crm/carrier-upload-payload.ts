// Pure helpers mapping ParsedCarrierFileResult into PII-free guardrail summaries and
// carrier observation payloads for the staging RPC.
import type {
  CanonicalReceiptObservation,
  CarrierId,
  CarrierReportKind,
  DetectionMode,
  GuardrailCode,
  HeaderMappingProposal,
  ParsedCarrierFileResult,
  ParseStats,
} from '@/lib/carrier-import/types';
import { normalizeHeaderKey } from '@/lib/carrier-import/values';
import type { Json } from '@/types/database';

export type DbCarrierReceiptStatus =
  'pendiente' | 'pendiente_exigible' | 'rechazado' | 'pagado' | 'cancelado' | 'otro';

export interface FileInspectionSummary {
  readonly fileName: string;
  readonly carrier: CarrierId | null;
  readonly reportKind: CarrierReportKind | null;
  readonly detectionMode: DetectionMode;
  readonly guardrails: readonly GuardrailCode[];
  readonly proposedMapping: HeaderMappingProposal;
  readonly stats: ParseStats;
  readonly rowErrorCount: number;
  readonly fileError?: string | undefined;
  readonly guidance: readonly string[];
}

export interface ParsedUploadedFile {
  readonly fileName: string;
  readonly parsed: ParsedCarrierFileResult;
}

export type UploadGuardrailStage = 'blocked' | 'needs_confirmation' | 'ready';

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
  file_too_large: 'El archivo excede el tamaño máximo permitido.',
  empty_file: 'El archivo está vacío.',
  too_many_rows: 'El archivo excede el límite máximo de filas permitido.',
  invalid_xlsx: 'No pudimos leer el archivo de Excel (.xlsx). Descárgalo de nuevo del portal.',
  missing_worksheet: 'El libro de Excel no contiene ninguna hoja legible.',
  header_not_found: 'No encontramos los encabezados esperados en este archivo.',
};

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
function hasRepeatedRenewal(parsed: ParsedCarrierFileResult): boolean {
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

/** Builds a strictly PII-free inspection summary for one parsed file. */
export function inspectUploadedFile(entry: ParsedUploadedFile): FileInspectionSummary {
  const { fileName, parsed } = entry;
  const guidance: string[] = [];
  if (parsed.fileError !== undefined) {
    guidance.push(
      FILE_ERROR_GUIDANCE[parsed.fileError] ??
        'No pudimos procesar este archivo. Verifica el formato e intenta de nuevo.',
    );
  }
  if (parsed.detectionMode === 'unrecognized' && parsed.fileError === undefined) {
    guidance.push(
      'No reconocimos el formato de este reporte. Sube los reportes de Cobranza (.csv) o Renovaciones (.xlsx) descargados directo del portal.',
    );
  }
  for (const code of parsed.guardrails) {
    guidance.push(GUARDRAIL_GUIDANCE[code]);
  }
  if (hasRepeatedRenewal(parsed)) {
    guidance.push(
      'El reporte tiene más de una renovación para la misma póliza. Revisa el archivo de origen.',
    );
  }
  return {
    fileName,
    carrier: parsed.carrier,
    reportKind: parsed.reportKind,
    detectionMode: parsed.detectionMode,
    guardrails: parsed.guardrails,
    proposedMapping: parsed.proposedMapping,
    stats: parsed.stats,
    rowErrorCount: parsed.rowErrors.length,
    ...(parsed.fileError !== undefined ? { fileError: parsed.fileError } : {}),
    guidance,
  };
}

const APPLY_ORDER: Readonly<Record<CarrierReportKind, number>> = {
  renewals: 0,
  pending_receipts: 1,
  paid_receipts: 2,
  cancelled_receipts: 3,
};

/** Orders files so renewals run before receipts, and pending before paid/cancelled. */
export function sortFilesForApply(
  files: readonly ParsedUploadedFile[],
): readonly ParsedUploadedFile[] {
  return [...files].sort((a, b) => {
    const orderA = a.parsed.reportKind !== null ? APPLY_ORDER[a.parsed.reportKind] : 99;
    const orderB = b.parsed.reportKind !== null ? APPLY_ORDER[b.parsed.reportKind] : 99;
    return orderA - orderB;
  });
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
  };
}

/** Builds a JSONB file entry accepted by the observation staging RPC. */
export function buildApplyUploadPayload(entry: ParsedUploadedFile): Json {
  const { fileName, parsed } = entry;
  const detectionMode = parsed.detectionMode === 'exact' ? 'exact' : 'fallback_confirmed';
  const base = {
    carrier: parsed.carrier ?? 'gnp',
    report_kind: parsed.reportKind ?? 'pending_receipts',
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
  };

  if (parsed.reportKind === 'renewals') {
    return {
      ...base,
      renewals: parsed.renewals.map((ren) => ({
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
        rejection_reason: ren.rejectionReason !== null ? ren.rejectionReason.slice(0, 200) : null,
        start_on: ren.coverageStartDate,
        end_on: ren.coverageEndDate,
        payment_frequency: ren.paymentFrequency !== null ? ren.paymentFrequency.slice(0, 40) : null,
        channel: ren.channel,
        previous_premium_centavos: ren.previousPremiumCentavos,
        new_premium_centavos: ren.newPremiumCentavos,
        source_row_number: ren.sourceRowNumber,
      })),
    };
  }

  return {
    ...base,
    receipts: parsed.receipts.map(receiptToRpcItem),
  };
}
