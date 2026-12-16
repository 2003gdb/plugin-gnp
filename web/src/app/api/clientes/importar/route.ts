// Carrier report upload endpoint (`POST /api/clientes/importar`), ONE file per request.
// The browser sends files one after another (preview, then confirm) so each body stays under the
// platform limit. Confirmed files go straight to the CRM through `apply_carrier_upload_batch`.
import type { NextRequest } from 'next/server';
import { z } from 'zod';
import { readCrmSession } from '@/lib/crm/agenda-session';
import { ISSUE_TEXT } from '@/lib/engine-portal/result';
import {
  MAX_XLSX_BYTES,
  parseCarrierFile,
  type ParsedCarrierFileResult,
  type ParseFileOptions,
} from '@/lib/carrier-import';
import { mexicoToday } from '@/lib/crm/carrier-calendar';
import {
  isSnapshotReport,
  reportContentIssue,
  reportIssueMessage,
} from '@/lib/crm/carrier-report-date';
import { inspectUploadedFile } from '@/lib/crm/carrier-upload-inspection';
import { acquireUploadSlot } from '@/lib/crm/carrier-upload-limit';
import {
  buildApplyUploadPayload,
  evaluateUploadStage,
  type ParsedUploadedFile,
} from '@/lib/crm/carrier-upload-payload';
import { createAdminClient } from '@/lib/supabase/admin';
import { logger } from '@/platform/logger';

/** One file per request keeps the body under Vercel's limit; the browser queues the rest. */
const MAX_FILES_PER_REQUEST = 1;
const HEADERS = { 'Cache-Control': 'private, no-store' };
const SAVE_ERROR = 'No se pudo guardar. Intenta de nuevo.';

const reportKindSchema = z.enum([
  'pending_receipts',
  'paid_receipts',
  'cancelled_receipts',
  'renewals',
  'policy_cancellations',
  'issued_policies',
]);

const confirmedMappingsSchema = z.record(
  z.string(),
  z.object({
    reportKind: reportKindSchema.optional(),
    mapping: z.record(z.string(), z.string()),
  }),
);

/** `apply_carrier_upload_batch` answer, one item per file (plan §12). */
const applyRpcResultSchema = z.object({
  upload_id: z.string(),
  already_imported: z.boolean(),
  counts: z.object({
    observations: z.number().int().nonnegative(),
    new_contacts: z.number().int().nonnegative(),
    new_policies: z.number().int().nonnegative(),
    updated_policies: z.number().int().nonnegative(),
  }),
});

type ConfirmedMappings = z.infer<typeof confirmedMappingsSchema>;

function json(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: HEADERS });
}

function parseConfirmedMappings(raw: FormDataEntryValue | null): ConfirmedMappings | null {
  if (raw === null || typeof raw !== 'string' || raw.trim() === '') return {};
  try {
    const validated = confirmedMappingsSchema.safeParse(JSON.parse(raw));
    return validated.success ? validated.data : null;
  } catch {
    return null;
  }
}

function tooLargeResult(): ParsedCarrierFileResult {
  return {
    carrier: null,
    reportKind: null,
    sourceReport: null,
    insurerLabel: null,
    detectionMode: 'unrecognized',
    proposedMapping: [],
    headerSignature: '',
    fileSha256: '',
    receipts: [],
    renewals: [],
    policyCancellations: [],
    issuedPolicies: [],
    sourceAsOf: null,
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
  };
}

async function parseFormFile(
  file: File,
  confirmedMappings: ConfirmedMappings,
): Promise<ParsedUploadedFile> {
  const fileName = file.name.trim() !== '' ? file.name.trim().slice(0, 255) : 'archivo';
  const override = confirmedMappings[fileName];
  const options: ParseFileOptions = {
    fileName,
    ...(override === undefined
      ? {}
      : {
          confirmedMapping: override.mapping,
          ...(override.reportKind === undefined
            ? {}
            : { confirmedReportKind: override.reportKind }),
        }),
  };
  const parsed =
    file.size > MAX_XLSX_BYTES
      ? tooLargeResult()
      : await parseCarrierFile(new Uint8Array(await file.arrayBuffer()), options);
  return { fileName, parsed };
}

type ApplyOutcome =
  | { readonly ok: true; readonly body: Record<string, unknown> }
  | { readonly ok: false; readonly code: string };

async function applyFile(agentId: string, entry: ParsedUploadedFile): Promise<ApplyOutcome> {
  let payload;
  try {
    payload = buildApplyUploadPayload(entry);
  } catch {
    logger.error('carrier_upload_payload_invalid', { agent: agentId });
    return { ok: false, code: 'payload_invalid' };
  }
  const { data, error } = await createAdminClient().rpc('apply_carrier_upload_batch', {
    p_agent: agentId,
    p_actor: agentId,
    p_files: [payload],
  });
  if (error !== null) {
    if (error.code === 'P0001' && reportIssueMessage(error.message) !== undefined) {
      return { ok: false, code: error.message };
    }
    logger.error('carrier_upload_apply_failed', { agent: agentId, code: error.code });
    return { ok: false, code: 'apply_failed' };
  }
  const results = z.array(applyRpcResultSchema).length(1).safeParse(data);
  if (!results.success || results.data[0] === undefined) {
    logger.error('carrier_upload_result_invalid', { agent: agentId });
    return { ok: false, code: 'invalid_response' };
  }
  const { upload_id, already_imported, counts } = results.data[0];
  logger.info('carrier_upload_applied', {
    agent: agentId,
    alreadyImported: already_imported,
    ...counts,
  });
  return {
    ok: true,
    body: {
      stage: 'applied',
      uploadId: upload_id,
      alreadyImported: already_imported,
      counts: {
        observations: counts.observations,
        newContacts: counts.new_contacts,
        newPolicies: counts.new_policies,
        updatedPolicies: counts.updated_policies,
      },
    },
  };
}

type ParsedRequest =
  | {
      readonly ok: true;
      readonly file: File;
      readonly confirmedMappings: ConfirmedMappings;
      readonly confirmGuardrails: boolean;
      readonly confirmStage: boolean;
    }
  | { readonly ok: false; readonly response: Response };

function badRequest(error: string): { readonly ok: false; readonly response: Response } {
  return { ok: false, response: json({ error }, 400) };
}

async function readUploadRequest(request: NextRequest): Promise<ParsedRequest> {
  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return badRequest('Envía el archivo como formulario multipart.');
  }
  const files = formData.getAll('files').filter((entry): entry is File => entry instanceof File);
  const [file] = files;
  if (file === undefined) return badRequest('Selecciona un archivo para importar.');
  if (files.length > MAX_FILES_PER_REQUEST) return badRequest('Envía un archivo por petición.');
  const confirmedMappings = parseConfirmedMappings(formData.get('confirmedMappings'));
  if (confirmedMappings === null) return badRequest('El mapeo de columnas no es válido.');
  return {
    ok: true,
    file,
    confirmedMappings,
    confirmGuardrails: formData.get('confirmGuardrails') === 'true',
    confirmStage: formData.get('confirmStage') === 'true',
  };
}

async function reviewUpload(agentId: string, entry: ParsedUploadedFile): Promise<Response> {
  const { carrier, reportKind, sourceReport, sourceAsOf, fileSha256 } = entry.parsed;
  if (!isSnapshotReport(reportKind) || carrier === null || sourceReport === null) {
    return json({ stage: 'needs_confirmation', files: [inspectUploadedFile(entry)] });
  }
  const { data: issue, error } = await createAdminClient().rpc('carrier_report_date_issue', {
    p_agent: agentId,
    p_carrier: carrier,
    p_kind: reportKind,
    p_report: sourceReport,
    p_sha: fileSha256,
    p_cutoff: sourceAsOf,
  });
  if (error !== null) {
    logger.error('carrier_upload_date_check_failed', { code: error.code });
    return json(
      {
        stage: 'error',
        error: 'No se pudo verificar la fecha del reporte. Intenta de nuevo.',
      },
      500,
    );
  }
  return json({
    stage: issue !== null ? 'blocked' : 'needs_confirmation',
    files: [inspectUploadedFile(entry, issue)],
  });
}

async function handleUpload(request: NextRequest, agentId: string): Promise<Response> {
  const parsedRequest = await readUploadRequest(request);
  if (!parsedRequest.ok) return parsedRequest.response;

  const { file, confirmedMappings, confirmGuardrails, confirmStage } = parsedRequest;
  const entry = await parseFormFile(file, confirmedMappings);
  const { parsed } = entry;
  const contentIssue = reportContentIssue(parsed, mexicoToday());
  const stage = evaluateUploadStage([entry], confirmGuardrails);
  if (stage === 'blocked' && entry.parsed.detectionMode === 'unrecognized') {
    logger.warn('carrier_upload_unrecognized', {
      agent: agentId,
      fileError: entry.parsed.fileError ?? null,
      headerSignature: entry.parsed.headerSignature.slice(0, 500),
    });
  }
  if (stage === 'blocked' || contentIssue !== null) {
    return json({ stage: 'blocked', files: [inspectUploadedFile(entry, contentIssue)] });
  }
  if (stage === 'needs_confirmation' || !confirmStage) return reviewUpload(agentId, entry);
  const applied = await applyFile(agentId, entry);
  if (!applied.ok) {
    const message = reportIssueMessage(applied.code);
    return json(
      { stage: 'error', code: applied.code, error: message ?? SAVE_ERROR },
      message === undefined ? 500 : 409,
    );
  }
  return json(applied.body);
}

export async function POST(request: NextRequest): Promise<Response> {
  const access = await readCrmSession();
  if (!access.ok) {
    return json({ error: ISSUE_TEXT[access.error] }, access.error === 'session' ? 401 : 403);
  }
  const slot = acquireUploadSlot(access.value.agentId);
  if (!slot.ok) return json({ stage: 'error', code: slot.code, error: slot.error }, 429);
  try {
    return await handleUpload(request, access.value.agentId);
  } finally {
    slot.release();
  }
}
