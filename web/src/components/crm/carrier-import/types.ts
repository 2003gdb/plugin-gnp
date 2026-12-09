// Client-side contracts and Spanish presentation labels for the Momento 1 upload modal.
import { z } from 'zod';
import type { CarrierReportKind } from '@/lib/carrier-import/types';

const reportKindSchema = z.enum([
  'pending_receipts',
  'paid_receipts',
  'cancelled_receipts',
  'renewals',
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

const fileInspectionSchema = z.object({
  fileName: z.string(),
  carrier: z.string().nullable(),
  reportKind: reportKindSchema.nullable(),
  detectionMode: z.enum(['exact', 'fallback_needs_confirmation', 'unrecognized']),
  guardrails: z.array(z.string()),
  proposedMapping: z.array(headerMappingEntrySchema),
  stats: parseStatsSchema,
  rowErrorCount: z.number(),
  fileError: z.string().optional(),
  guidance: z.array(z.string()),
});

const uploadSummarySchema = z.object({
  totalFiles: z.number(),
  matchedPolicies: z.number(),
  ambiguousPolicies: z.number(),
  unmatchedPolicies: z.number(),
  paidReceipts: z.number(),
  pendingReceipts: z.number(),
  rejectedReceipts: z.number(),
  cancelledReceipts: z.number(),
  renewals: z.number(),
  alreadyImported: z.number(),
  previouslyWithdrawn: z.number(),
});

export const uploadResponseSchema = z.discriminatedUnion('stage', [
  z.object({
    stage: z.literal('staged'),
    uploadIds: z.array(z.string()),
    summary: uploadSummarySchema,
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
export type UploadSummary = z.infer<typeof uploadSummarySchema>;
export type UploadApiResponse = z.infer<typeof uploadResponseSchema>;

export const REPORT_KIND_LABELS: Readonly<Record<CarrierReportKind, string>> = {
  pending_receipts: 'Pendientes',
  paid_receipts: 'Pagadas',
  cancelled_receipts: 'Canceladas',
  renewals: 'Renovaciones',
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
  return simple.success ? simple.data.error : 'No se pudieron procesar los archivos.';
}
