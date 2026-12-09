// Multi-file carrier report upload endpoint (`POST /api/clientes/importar`).
// Previews and stages insurer observations for review under the signed-in agent.
import type { NextRequest } from 'next/server';
import { z } from 'zod';
import { readCrmSession } from '@/lib/crm/agenda-session';
import { ISSUE_TEXT } from '@/lib/engine-portal/result';
import {
  MAX_XLSX_BYTES,
  parseCarrierFile,
  type CarrierReportKind,
  type ParseFileOptions,
} from '@/lib/carrier-import';
import {
  buildApplyUploadPayload,
  evaluateUploadStage,
  inspectUploadedFile,
  sortFilesForApply,
  toDbCarrierReceiptStatus,
  type ParsedUploadedFile,
} from '@/lib/crm/carrier-upload-payload';
import { createAdminClient } from '@/lib/supabase/admin';
import { logger } from '@/platform/logger';

const MAX_FILES_PER_REQUEST = 20;
const HEADERS = { 'Cache-Control': 'private, no-store' };

const reportKindSchema = z.enum([
  'pending_receipts',
  'paid_receipts',
  'cancelled_receipts',
  'renewals',
]);

const confirmedMappingsSchema = z.record(
  z.string(),
  z.object({
    reportKind: reportKindSchema.optional(),
    mapping: z.record(z.string(), z.string()),
  }),
);

const stageRpcResultSchema = z.object({
  already_imported: z.boolean(),
  upload_id: z.string(),
  withdrawn: z.boolean(),
  counts: z.object({
    matched_policies: z.number().int().nonnegative(),
    ambiguous_policies: z.number().int().nonnegative(),
    unmatched_policies: z.number().int().nonnegative(),
  }),
});

type ConfirmedMappings = z.infer<typeof confirmedMappingsSchema>;

interface UploadSummary {
  totalFiles: number;
  matchedPolicies: number;
  ambiguousPolicies: number;
  unmatchedPolicies: number;
  paidReceipts: number;
  pendingReceipts: number;
  rejectedReceipts: number;
  cancelledReceipts: number;
  renewals: number;
  alreadyImported: number;
  previouslyWithdrawn: number;
}

function emptySummary(totalFiles: number): UploadSummary {
  return {
    totalFiles,
    matchedPolicies: 0,
    ambiguousPolicies: 0,
    unmatchedPolicies: 0,
    paidReceipts: 0,
    pendingReceipts: 0,
    rejectedReceipts: 0,
    cancelledReceipts: 0,
    renewals: 0,
    alreadyImported: 0,
    previouslyWithdrawn: 0,
  };
}

function parseConfirmedMappings(raw: FormDataEntryValue | null): ConfirmedMappings | null {
  if (raw === null || typeof raw !== 'string' || raw.trim() === '') return {};
  try {
    const parsedJson: unknown = JSON.parse(raw);
    const validated = confirmedMappingsSchema.safeParse(parsedJson);
    return validated.success ? validated.data : null;
  } catch {
    return null;
  }
}

function parseOptionsFor(
  fileName: string,
  index: number,
  confirmedMappings: ConfirmedMappings,
): ParseFileOptions {
  const override = confirmedMappings[fileName] ?? confirmedMappings[String(index)];
  if (override === undefined) return { fileName };
  return {
    fileName,
    confirmedMapping: override.mapping,
    ...(override.reportKind !== undefined ? { confirmedReportKind: override.reportKind } : {}),
  };
}

function accumulateReceiptCounts(summary: UploadSummary, entry: ParsedUploadedFile): void {
  const kind: CarrierReportKind | null = entry.parsed.reportKind;
  if (kind === 'renewals') {
    summary.renewals += entry.parsed.renewals.length;
    return;
  }
  if (kind === 'paid_receipts') {
    summary.paidReceipts += entry.parsed.receipts.length;
    return;
  }
  if (kind === 'cancelled_receipts') {
    summary.cancelledReceipts += entry.parsed.receipts.length;
    return;
  }
  if (kind === 'pending_receipts') {
    summary.pendingReceipts += entry.parsed.receipts.length;
    for (const receipt of entry.parsed.receipts) {
      if (!receipt.isAdditionalContribution && toDbCarrierReceiptStatus(receipt) === 'rechazado') {
        summary.rejectedReceipts += 1;
      }
    }
  }
}

async function parseFormFiles(
  files: readonly File[],
  confirmedMappings: ConfirmedMappings,
): Promise<ParsedUploadedFile[]> {
  const results: ParsedUploadedFile[] = [];
  for (let i = 0; i < files.length; i += 1) {
    const file = files[i];
    if (file === undefined) continue;
    const fileName =
      file.name.trim() !== '' ? file.name.trim().slice(0, 255) : `archivo-${String(i + 1)}`;
    const options = parseOptionsFor(fileName, i, confirmedMappings);
    const bytes =
      file.size > MAX_XLSX_BYTES ? new Uint8Array(0) : new Uint8Array(await file.arrayBuffer());
    const parsed =
      file.size > MAX_XLSX_BYTES
        ? {
            carrier: null,
            reportKind: null,
            detectionMode: 'unrecognized' as const,
            proposedMapping: [],
            headerSignature: '',
            fileSha256: '',
            receipts: [],
            renewals: [],
            rowErrors: [],
            guardrails: [],
            stats: {
              totalDataRows: 0,
              parsedRows: 0,
              skippedRows: 0,
              errorCount: 0,
              duplicateFolioCount: 0,
            },
            fileError: 'file_too_large',
          }
        : await parseCarrierFile(bytes, options);
    results.push({ fileName, parsed });
  }
  return results;
}

async function stageParsedFiles(
  agentId: string,
  parsedFiles: readonly ParsedUploadedFile[],
): Promise<
  | { readonly ok: true; readonly uploadIds: string[]; readonly summary: UploadSummary }
  | { readonly ok: false; readonly code: string }
> {
  const db = createAdminClient();
  const ordered = sortFilesForApply(parsedFiles);
  const uploadIds: string[] = [];
  const summary = emptySummary(ordered.length);

  const { data, error } = await db.rpc('stage_gnp_carrier_upload_batch', {
    p_agent: agentId,
    p_actor: agentId,
    p_files: ordered.map(buildApplyUploadPayload),
  });
  if (error !== null) {
    logger.error('carrier_upload_stage_failed', { agent: agentId, code: error.code });
    return { ok: false, code: 'stage_failed' };
  }
  const results = z.array(stageRpcResultSchema).length(ordered.length).safeParse(data);
  if (!results.success) {
    logger.error('carrier_upload_result_invalid', { agent: agentId });
    return { ok: false, code: 'invalid_response' };
  }
  for (const [index, result] of results.data.entries()) {
    if (result.withdrawn) {
      summary.previouslyWithdrawn += 1;
      continue;
    }
    if (result.already_imported) {
      summary.alreadyImported += 1;
      continue;
    }
    uploadIds.push(result.upload_id);
    summary.matchedPolicies += result.counts.matched_policies;
    summary.ambiguousPolicies += result.counts.ambiguous_policies;
    summary.unmatchedPolicies += result.counts.unmatched_policies;
    const entry = ordered[index];
    if (entry !== undefined) accumulateReceiptCounts(summary, entry);
  }
  return { ok: true, uploadIds, summary };
}

type ParsedUploadRequest =
  | {
      readonly ok: true;
      readonly files: readonly File[];
      readonly confirmedMappings: ConfirmedMappings;
      readonly confirmGuardrails: boolean;
      readonly confirmStage: boolean;
    }
  | { readonly ok: false; readonly response: Response };

async function readUploadRequest(request: NextRequest): Promise<ParsedUploadRequest> {
  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return {
      ok: false,
      response: Response.json(
        { error: 'Envía los archivos como formulario multipart.' },
        { status: 400, headers: HEADERS },
      ),
    };
  }
  const files = formData.getAll('files').filter((entry): entry is File => entry instanceof File);
  if (files.length === 0) {
    return {
      ok: false,
      response: Response.json(
        { error: 'Selecciona al menos un archivo para importar.' },
        { status: 400, headers: HEADERS },
      ),
    };
  }
  if (files.length > MAX_FILES_PER_REQUEST) {
    return {
      ok: false,
      response: Response.json(
        { error: `Puedes subir hasta ${String(MAX_FILES_PER_REQUEST)} archivos a la vez.` },
        { status: 400, headers: HEADERS },
      ),
    };
  }
  const confirmedMappings = parseConfirmedMappings(formData.get('confirmedMappings'));
  if (confirmedMappings === null) {
    return {
      ok: false,
      response: Response.json(
        { error: 'El mapeo de columnas no es válido.' },
        { status: 400, headers: HEADERS },
      ),
    };
  }
  return {
    ok: true,
    files,
    confirmedMappings,
    confirmGuardrails: formData.get('confirmGuardrails') === 'true',
    confirmStage: formData.get('confirmStage') === 'true',
  };
}

export async function POST(request: NextRequest): Promise<Response> {
  const access = await readCrmSession();
  if (!access.ok) {
    return Response.json(
      { error: ISSUE_TEXT[access.error] },
      { status: access.error === 'session' ? 401 : 403, headers: HEADERS },
    );
  }

  const parsedRequest = await readUploadRequest(request);
  if (!parsedRequest.ok) return parsedRequest.response;

  const parsedFiles = await parseFormFiles(parsedRequest.files, parsedRequest.confirmedMappings);
  const stage = evaluateUploadStage(parsedFiles, parsedRequest.confirmGuardrails);
  if (stage !== 'ready' || !parsedRequest.confirmStage) {
    return Response.json(
      {
        stage: stage === 'blocked' ? 'blocked' : 'needs_confirmation',
        files: parsedFiles.map(inspectUploadedFile),
      },
      { status: 200, headers: HEADERS },
    );
  }

  const staged = await stageParsedFiles(access.value.agentId, parsedFiles);
  if (!staged.ok) {
    return Response.json(
      {
        stage: 'error',
        code: staged.code,
        error: 'No se pudieron guardar los archivos. Intenta de nuevo.',
      },
      { status: 500, headers: HEADERS },
    );
  }

  logger.info('carrier_uploads_staged', {
    agent: access.value.agentId,
    totalFiles: staged.summary.totalFiles,
    matchedPolicies: staged.summary.matchedPolicies,
    ambiguousPolicies: staged.summary.ambiguousPolicies,
    unmatchedPolicies: staged.summary.unmatchedPolicies,
  });

  return Response.json(
    { stage: 'staged', uploadIds: staged.uploadIds, summary: staged.summary },
    { status: 200, headers: HEADERS },
  );
}
