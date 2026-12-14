// Client-side contracts and Spanish presentation labels for the Momento 1 upload modal.
import { z } from 'zod';
import type { CarrierReportKind } from '@/lib/carrier-import/types';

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

/** One line per carrier whose recommended set is incomplete in this batch (warning, not blocking). */
export function missingReportNotices(files: readonly FileInspection[]): readonly string[] {
  const seen = new Map<string, FileInspection>();
  const present = new Set<string>();
  for (const file of files) {
    if (file.carrier === null || file.sourceReport === null) continue;
    seen.set(file.carrier, file);
    present.add(`${file.carrier}:${file.sourceReport}`);
  }
  const notices: string[] = [];
  for (const [carrier, file] of seen) {
    const missing = file.recommended.filter((r) => !present.has(`${carrier}:${r.sourceReport}`));
    if (missing.length === 0) continue;
    const list = missing.map((r) => `*${r.title}* (${r.screen})`);
    notices.push(
      `De ${file.carrierLabel ?? carrier} ${missing.length === 1 ? 'falta' : 'faltan'} ${list.join(', ')}`,
    );
  }
  return notices;
}
