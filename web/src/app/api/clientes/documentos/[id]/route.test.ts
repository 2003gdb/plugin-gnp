import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GET } from './route';

const boundary = vi.hoisted(() => ({ actor: vi.fn(), service: vi.fn() }));
vi.mock('server-only', () => ({}));
vi.mock('@/lib/crm/portfolio-actor', () => ({ actorFor: boundary.actor }));
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: boundary.service }));

const AGENT = '20000000-0000-4000-8000-000000000001';
const DOC_ID = '20000000-0000-4000-8000-000000000009';

function mockDb(options: {
  doc?: { storage_path: string; file_name: string } | null;
  signedUrl?: string;
}) {
  const createSignedUrl = vi
    .fn()
    .mockResolvedValue({ data: { signedUrl: options.signedUrl ?? 'https://storage.test/signed' }, error: null });
  const maybeSingle = vi.fn().mockResolvedValue({ data: options.doc ?? null, error: null });
  const eqAgent = vi.fn().mockReturnValue({ maybeSingle });
  const eqId = vi.fn().mockReturnValue({ eq: eqAgent });
  const select = vi.fn().mockReturnValue({ eq: eqId });
  const from = vi.fn().mockReturnValue({ select });
  const storageFrom = vi.fn().mockReturnValue({ createSignedUrl });
  boundary.service.mockReturnValue({ from, storage: { from: storageFrom } });
  return { createSignedUrl, eqAgent };
}

function call(url: string, id = DOC_ID) {
  return GET(new Request(url), {
    params: Promise.resolve({ id }),
  });
}

beforeEach(() => {
  boundary.actor.mockReset().mockResolvedValue({ agent: AGENT, actor: AGENT });
});

describe('GET /api/clientes/documentos/[id]', () => {
  it('rejects non-UUID document ids with 404 before checking auth', async () => {
    const res = await call('https://app.test/api/clientes/documentos/not-a-uuid', 'not-a-uuid');
    expect(res.status).toBe(404);
    expect(boundary.actor).not.toHaveBeenCalled();
  });

  it('returns 401 when unauthenticated and 404 when viewAs is denied', async () => {
    boundary.actor.mockResolvedValueOnce(null);
    const own = await call(`https://app.test/api/clientes/documentos/${DOC_ID}`);
    expect(own.status).toBe(401);

    boundary.actor.mockResolvedValueOnce(null);
    const viewed = await call(`https://app.test/api/clientes/documentos/${DOC_ID}?agentId=${AGENT}`);
    expect(viewed.status).toBe(404);
  });

  it('redirects to a short-lived signed URL for viewing and passes download filename on download', async () => {
    const doc = { storage_path: `${AGENT}/file.pdf`, file_name: 'poliza.pdf' };
    const { createSignedUrl, eqAgent } = mockDb({ doc, signedUrl: 'https://storage.test/ok' });

    const viewRes = await call(`https://app.test/api/clientes/documentos/${DOC_ID}`);
    expect(viewRes.status).toBe(302);
    expect(viewRes.headers.get('location')).toBe('https://storage.test/ok');
    expect(viewRes.headers.get('cache-control')).toBe('private, no-store');
    expect(eqAgent).toHaveBeenCalledWith('agent_id', AGENT);
    expect(createSignedUrl).toHaveBeenCalledWith(doc.storage_path, 60, undefined);

    const dlRes = await call(`https://app.test/api/clientes/documentos/${DOC_ID}?download=1`);
    expect(dlRes.status).toBe(302);
    expect(createSignedUrl).toHaveBeenCalledWith(doc.storage_path, 60, { download: 'poliza.pdf' });
  });

  it('returns 404 when the document does not belong to the agent', async () => {
    mockDb({ doc: null });
    const res = await call(`https://app.test/api/clientes/documentos/${DOC_ID}`);
    expect(res.status).toBe(404);
  });
});
