// Client-side contracts and Spanish presentation labels for the Momento 1 upload modal.
import { z } from 'zod';
import type { CarrierReportKind } from '@/lib/carrier-import/types';
import type { ChecklistReport, ReportChecklistGroup } from '@/lib/crm/report-checklist';

const reportKindSchema = z.enum([
  'pending_receipts',
  'paid_receipts',
  'cancelled_receipts',
  'renewals',
  'policy_cancellations',
  'issued_policies',
]);

const headerMappingEntrySchema = z.object({
  canonicalField: z.string(),
  matchedHeader: z.string(),
  confidence: z.enum(['exact', 'alias', 'pattern']),
});

const parseStatsSchema = z.object({
  totalDataRows: z.number(),
  parsedRows: z.number(),
  skippedRows: z.number(),
  errorCount: z.number(),
  duplicateFolioCount: z.number(),
});

const recommendedReportSchema = z.object({
  sourceReport: z.string(),
  title: z.string(),
  screen: z.string(),
});

const fileInspectionSchema = z.object({
  fileName: z.string(),
  carrier: z.string().nullable(),
  carrierLabel: z.string().nullable(),
  sourceReport: z.string().nullable(),
  reportTitle: z.string().nullable(),
  recommended: z.array(recommendedReportSchema),
  reportKind: reportKindSchema.nullable(),
  detectionMode: z.enum(['exact', 'fallback_needs_confirmation', 'unrecognized']),
  guardrails: z.array(z.string()),
  proposedMapping: z.array(headerMappingEntrySchema),
  stats: parseStatsSchema,
  rowErrorCount: z.number(),
  sourceAsOf: z.string().nullable().optional(),
  fileError: z.string().optional(),
  guidance: z.array(z.string()),
});

const applyCountsSchema = z.object({
  observations: z.number(),
  newContacts: z.number(),
  newPolicies: z.number(),
  updatedPolicies: z.number(),
});

export const uploadResponseSchema = z.discriminatedUnion('stage', [
  z.object({
    stage: z.literal('applied'),
    uploadId: z.string(),
    alreadyImported: z.boolean(),
    counts: applyCountsSchema,
  }),
  z.object({
    stage: z.literal('needs_confirmation'),
    files: z.array(fileInspectionSchema),
  }),
  z.object({
    stage: z.literal('blocked'),
    files: z.array(fileInspectionSchema),
  }),
  z.object({
    stage: z.literal('error'),
    code: z.string().optional(),
    error: z.string(),
  }),
]);

export type FileInspection = z.infer<typeof fileInspectionSchema>;
export type ApplyCounts = z.infer<typeof applyCountsSchema>;
export type UploadApiResponse = z.infer<typeof uploadResponseSchema>;

export const REPORT_KIND_LABELS: Readonly<Record<CarrierReportKind, string>> = {
  pending_receipts: 'Pendientes',
  paid_receipts: 'Pagadas',
  cancelled_receipts: 'Canceladas',
  renewals: 'Renovaciones',
  policy_cancellations: 'Cancelaciones de póliza',
  issued_policies: 'Pólizas emitidas',
};

const FIELD_LABELS: Readonly<Record<string, string>> = {
  policyNumber: 'Póliza',
  renewedPolicyNumber: 'Póliza renovada',
  clientName: 'Cliente',
  policyholderName: 'Contratante',
  folio: 'Folio',
  amount: 'Monto',
  currency: 'Moneda',
  periodStart: 'Inicio periodo',
  periodEnd: 'Fin periodo',
  coverageStartDate: 'Inicio vigencia',
  coverageEndDate: 'Fin vigencia',
  channel: 'Conducto',
  status: 'Estatus',
  rawCarrierStatus: 'Estatus',
  lineOfBusiness: 'Ramo',
  paymentDate: 'Fecha de pago',
  cancellationDate: 'Fecha cancelación',
  previousPremium: 'Prima anterior',
  newPremium: 'Prima nueva',
};

export function fieldLabel(canonicalField: string): string {
  return FIELD_LABELS[canonicalField] ?? canonicalField;
}

export function buildConfirmedMappingsPayload(
  files: readonly FileInspection[],
): Record<string, { reportKind?: CarrierReportKind; mapping: Record<string, string> }> {
  const payload: Record<
    string,
    { reportKind?: CarrierReportKind; mapping: Record<string, string> }
  > = {};
  for (const file of files) {
    if (file.proposedMapping.length === 0) continue;
    const mapping: Record<string, string> = {};
    for (const entry of file.proposedMapping) {
      mapping[entry.canonicalField] = entry.matchedHeader;
    }
    payload[file.fileName] = {
      ...(file.reportKind !== null ? { reportKind: file.reportKind } : {}),
      mapping,
    };
  }
  return payload;
}

export function parseUploadError(json: unknown): string {
  const simple = z.object({ error: z.string() }).safeParse(json);
  return simple.success ? simple.data.error : 'No se pudo procesar el archivo. Intenta de nuevo.';
}

/** Order in which a batch is saved: renewals first, then issued, pending, paid, cancelled. */
const APPLY_ORDER: Readonly<Record<CarrierReportKind, number>> = {
  renewals: 0,
  issued_policies: 1,
  pending_receipts: 2,
  paid_receipts: 3,
  cancelled_receipts: 4,
  policy_cancellations: 5,
};

export function applyOrder(kind: CarrierReportKind | null): number {
  return kind === null ? 99 : APPLY_ORDER[kind];
}

export interface ReportProgress {
  readonly total: number;
  readonly covered: number;
  readonly previouslySaved: number;
  readonly missing: readonly ChecklistReport[];
}

export function reportProgress(
  group: ReportChecklistGroup,
  ready: readonly (Pick<FileInspection, 'carrier' | 'sourceReport'> | null)[],
): ReportProgress {
  const selected = new Set(
    ready.filter((file) => file?.carrier === group.carrier).map((file) => file?.sourceReport),
  );
  const outstanding = group.reports.filter((report) => !selected.has(report.sourceReport));
  const missing = outstanding.filter((report) => report.isDue);
  return {
    total: group.reports.length,
    covered: group.reports.length - missing.length,
    previouslySaved: outstanding.length - missing.length,
    missing,
  };
}
