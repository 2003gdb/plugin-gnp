import { NextRequest } from 'next/server';
import { z } from 'zod';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ParsedCarrierFileResult } from '@/lib/carrier-import/types';
import { resetUploadLimits } from '@/lib/crm/carrier-upload-limit';

const AGENT_ID = '0193b2c4-0000-7000-8000-000000000001';
const UPLOAD_ID = '0193b2c4-0000-7000-8000-000000000010';

const mocks = vi.hoisted(() => ({
  readCrmSession: vi.fn(),
  parseCarrierFile: vi.fn(),
  rpc: vi.fn(),
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

vi.mock('server-only', () => ({}));
vi.mock('@/lib/crm/agenda-session', () => ({ readCrmSession: mocks.readCrmSession }));
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({ rpc: mocks.rpc }) }));
vi.mock('@/platform/logger', () => ({ logger: mocks.logger }));
vi.mock('@/lib/carrier-import', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  parseCarrierFile: mocks.parseCarrierFile,
}));

const { POST } = await import('./route');

const bodySchema = z.object({
  stage: z.string().optional(),
  code: z.string().optional(),
  alreadyImported: z.boolean().optional(),
  files: z
    .array(
      z.object({
        guidance: z.array(z.string()),
        carrierLabel: z.string().nullable(),
        reportTitle: z.string().nullable(),
      }),
    )
    .optional(),
});

async function bodyOf(res: Response): Promise<z.infer<typeof bodySchema>> {
  return bodySchema.parse(await res.json());
}

function parsed(overrides: Partial<ParsedCarrierFileResult> = {}): ParsedCarrierFileResult {
  return {
    carrier: 'gnp',
    reportKind: 'pending_receipts',
    detectionMode: 'exact',
    proposedMapping: [],
    headerSignature: 'sig-1',
    fileSha256: 'a'.repeat(64),
    receipts: [],
    renewals: [],
    policyCancellations: [],
    issuedPolicies: [],
    sourceReport: 'gnp_pendientes',
    insurerLabel: 'GNP',
    sourceAsOf: null,
    rowErrors: [],
    guardrails: [],
    stats: {
      totalDataRows: 1,
      parsedRows: 1,
      skippedRows: 0,
      errorCount: 0,
      duplicateFolioCount: 0,
    },
    ...overrides,
  };
}

function request(
  options: {
    files?: number;
    confirm?: boolean;
    confirmedSubset?: boolean;
    sourceAsOf?: string;
  } = {},
): NextRequest {
  const form = new FormData();
  for (let i = 0; i < (options.files ?? 1); i += 1) {
    form.append('files', new File(['x'], `reporte-secreto-${String(i)}.csv`));
  }
  if (options.confirm === true) {
    form.set('confirmStage', 'true');
    form.set('confirmGuardrails', String(options.confirmedSubset === true));
  }
  if (options.sourceAsOf !== undefined) form.set('sourceAsOf', options.sourceAsOf);
  return new NextRequest('http://localhost/api/clientes/importar', { method: 'POST', body: form });
}

const rpcItem = {
  upload_id: UPLOAD_ID,
  already_imported: false,
  counts: { observations: 5, new_contacts: 1, new_policies: 2, updated_policies: 3 },
};

beforeEach(() => {
  vi.resetAllMocks();
  resetUploadLimits();
  mocks.readCrmSession.mockResolvedValue({ ok: true, value: { agentId: AGENT_ID } });
  mocks.parseCarrierFile.mockResolvedValue(parsed());
  mocks.rpc.mockResolvedValue({ data: null, error: null });
});

describe('POST /api/clientes/importar', () => {
  it('rejects anonymous callers', async () => {
    mocks.readCrmSession.mockResolvedValue({ ok: false, error: 'session' });
    expect((await POST(request())).status).toBe(401);
    expect(mocks.parseCarrierFile).not.toHaveBeenCalled();
  });

  it('accepts one file per request only', async () => {
    const res = await POST(request({ files: 2 }));
    expect(res.status).toBe(400);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it('blocks an unrecognized file with a guide hint and logs no file name', async () => {
    mocks.parseCarrierFile.mockResolvedValue(
      parsed({
        carrier: null,
        reportKind: null,
        sourceReport: null,
        insurerLabel: null,
        detectionMode: 'unrecognized',
      }),
    );
    const body = await bodyOf(await POST(request()));
    expect(body.stage).toBe('blocked');
    expect(body.files?.[0]?.guidance[0]).toContain(
      'Consulta la guía y vuelve a descargar el archivo.',
    );
    expect(JSON.stringify(mocks.logger.warn.mock.calls)).not.toContain('secreto');
  });

  it('previews a recognized file without saving it', async () => {
    const body = await bodyOf(await POST(request()));
    expect(body.stage).toBe('needs_confirmation');
    expect(body.files?.[0]).toMatchObject({
      carrierLabel: 'GNP',
      reportTitle: 'Pólizas pendientes',
    });
    expect(mocks.rpc).toHaveBeenCalledExactlyOnceWith(
      'carrier_report_date_issue',
      expect.objectContaining({ p_report: 'gnp_pendientes', p_cutoff: null }),
    );
  });

  it('blocks a new snapshot with no cutoff and asks for the original export', async () => {
    mocks.rpc.mockResolvedValue({ data: 'report_date_required', error: null });
    const body = await bodyOf(await POST(request()));
    expect(body.stage).toBe('blocked');
    expect(body.files?.[0]?.guidance[0]).toContain('archivo original sin renombrarlo');
    expect(mocks.rpc).not.toHaveBeenCalledWith('apply_carrier_upload_batch', expect.anything());
  });

  it('saves the cutoff read from the export regardless of a client-supplied date', async () => {
    mocks.parseCarrierFile.mockResolvedValue(parsed({ sourceAsOf: '2026-12-09' }));
    mocks.rpc.mockResolvedValue({ data: [rpcItem], error: null });
    const body = await bodyOf(await POST(request({ confirm: true, sourceAsOf: '2026-12-16' })));
    expect(body.stage).toBe('applied');
    expect(mocks.parseCarrierFile).toHaveBeenCalledWith(expect.any(Uint8Array), {
      fileName: 'reporte-secreto-0.csv',
    });
    expect(mocks.rpc).toHaveBeenCalledWith(
      'apply_carrier_upload_batch',
      expect.objectContaining({
        p_files: [expect.objectContaining({ source_as_of: '2026-12-09' })],
      }),
    );
  });

  it('asks for separate confirmation of a possibly filtered snapshot', async () => {
    mocks.parseCarrierFile.mockResolvedValue(
      parsed({
        sourceAsOf: '2026-12-09',
        guardrails: ['filtered_subset_suspected'],
      }),
    );
    expect((await bodyOf(await POST(request({ confirm: true })))).stage).toBe('needs_confirmation');
    expect(mocks.rpc).not.toHaveBeenCalledWith('apply_carrier_upload_batch', expect.anything());

    mocks.rpc.mockResolvedValue({ data: [rpcItem], error: null });
    expect(
      (await bodyOf(await POST(request({ confirm: true, confirmedSubset: true })))).stage,
    ).toBe('applied');
  });

  it('blocks a truncated snapshot without asking the database to apply it', async () => {
    mocks.parseCarrierFile.mockResolvedValue(
      parsed({
        rowErrors: [{ row: 3, column: 'policyNumber', code: 'invalid_id' }],
      }),
    );
    const body = await bodyOf(await POST(request({ confirm: true })));
    expect(body.stage).toBe('blocked');
    expect(body.files?.[0]?.guidance[0]).toContain('filas con errores');
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it('returns a stale-file message if another upload overtakes the preview', async () => {
    mocks.rpc.mockResolvedValue({
      data: null,
      error: { code: 'P0001', message: 'report_date_older' },
    });
    const response = await POST(request({ confirm: true }));
    expect(response.status).toBe(409);
    expect(await bodyOf(response)).toMatchObject({ stage: 'error', code: 'report_date_older' });
  });

  it('applies a confirmed file and maps the RPC counts', async () => {
    mocks.rpc.mockResolvedValue({ data: [rpcItem], error: null });
    const res = await POST(request({ confirm: true }));
    expect(await res.json()).toEqual({
      stage: 'applied',
      uploadId: UPLOAD_ID,
      alreadyImported: false,
      counts: { observations: 5, newContacts: 1, newPolicies: 2, updatedPolicies: 3 },
    });
    expect(mocks.rpc).toHaveBeenCalledWith(
      'apply_carrier_upload_batch',
      expect.objectContaining({
        p_agent: AGENT_ID,
        p_files: [expect.objectContaining({ carrier: 'gnp', insurer_label: 'GNP' })],
      }),
    );
  });

  it('reports an already imported file', async () => {
    mocks.rpc.mockResolvedValue({ data: [{ ...rpcItem, already_imported: true }], error: null });
    const body = await bodyOf(await POST(request({ confirm: true })));
    expect(body.alreadyImported).toBe(true);
  });

  it('returns a 500 without personal data when the RPC fails', async () => {
    mocks.rpc.mockResolvedValue({
      data: null,
      error: { code: '22023', message: 'Ana Pérez 5512345678' },
    });
    const res = await POST(request({ confirm: true }));
    const text = await res.text();
    expect(res.status).toBe(500);
    expect(text).toContain('No se pudo guardar. Intenta de nuevo.');
    expect(text).not.toContain('Ana');
    expect(JSON.stringify(mocks.logger.error.mock.calls)).not.toContain('Ana');
    expect(mocks.logger.error).toHaveBeenCalledWith('carrier_upload_apply_failed', {
      agent: AGENT_ID,
      code: '22023',
    });
  });

  it('returns a 500 when the RPC answer has an unexpected shape', async () => {
    mocks.rpc.mockResolvedValue({ data: [{ upload_id: UPLOAD_ID }], error: null });
    expect((await POST(request({ confirm: true }))).status).toBe(500);
  });

  it('answers 429 once the agent exceeds the per-minute cap', async () => {
    for (let i = 0; i < 60; i += 1) await POST(request());
    const res = await POST(request());
    expect(res.status).toBe(429);
    expect((await bodyOf(res)).code).toBe('rate_limited');
  });

  it('releases the agent slot when a request fails', async () => {
    mocks.parseCarrierFile.mockRejectedValueOnce(new Error('boom'));
    await expect(POST(request())).rejects.toThrow('boom');
    expect((await POST(request())).status).toBe(200);
  });
});
