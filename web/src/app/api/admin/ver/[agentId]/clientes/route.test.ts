import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GET } from './route';

const access = vi.hoisted(() => ({
  currentAdmin: vi.fn(),
  listCases: vi.fn(),
  select: vi.fn(),
  upsert: vi.fn(),
}));

vi.mock('server-only', () => ({}));
vi.mock(import('@/lib/admin/admins'), async (importOriginal) => ({
  ...(await importOriginal()),
  currentAdmin: access.currentAdmin,
}));
vi.mock('@/lib/engine-portal/case-file', () => ({
  listCases: access.listCases,
}));
vi.mock('@/lib/engine-portal/server', () => ({
  enginePortalSession: () => Promise.resolve({ ok: false, error: 'session' }),
}));
vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: (table: string) =>
      table === 'whatsapp_connections'
        ? {
            select: () => ({
              eq: () => ({
                maybeSingle: () =>
                  Promise.resolve({
                    data: { provider: 'kapso', status: 'connected' },
                    error: null,
                  }),
              }),
            }),
          }
        : { select: access.select, upsert: access.upsert },
  }),
}));

const adminId = '11111111-1111-4111-8111-111111111111';
const agentId = '22222222-2222-4222-8222-222222222222';
const linked = {
  id: '33333333-3333-4333-8333-333333333333',
  wa_id: '+12025550101',
  name: 'Existing test contact',
  client_type: 'prospecto',
  insurers: [],
};
const unmatched = {
  conversation_id: '44444444-4444-4444-8444-444444444444',
  customer_whatsapp: '+12025550102',
};

function loadQueue() {
  return GET(new NextRequest(`http://localhost/api/admin/ver/${agentId}/clientes?atender=todas`), {
    params: Promise.resolve({ agentId }),
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  access.listCases.mockResolvedValue({
    ok: true,
    value: [
      {
        conversation_id: '55555555-5555-4555-8555-555555555555',
        customer_whatsapp: linked.wa_id,
      },
      unmatched,
    ].map((conversation) => ({
      ...conversation,
      crm_stage: 'requiere_agente',
      situation: 'ended',
      last_customer_message_at: null,
    })),
  });
  access.select.mockReturnValue({
    eq: () => ({ in: () => Promise.resolve({ data: [linked], error: null }) }),
  });
  access.upsert.mockResolvedValue({ error: null });
});

describe('viewed attention queue', () => {
  it.each(['admin', 'owner'] as const)(
    'returns existing contacts and virtual cases without creating prospects for %s',
    async (role) => {
      access.currentAdmin.mockResolvedValue({ id: adminId, role });
      const response = await loadQueue();
      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({
        rows: [
          { id: linked.id, name: linked.name },
          { id: `case:${unmatched.conversation_id}`, name: 'Conversación de WhatsApp' },
        ],
        attention: { counts: { te_busca: 2 } },
      });
      expect(access.select).toHaveBeenCalledOnce();
      expect(access.upsert).not.toHaveBeenCalled();
    },
  );

  it('denies access before reading any contact or case without an authorized session', async () => {
    access.currentAdmin.mockResolvedValue(null);
    const response = await loadQueue();
    expect(response.status).toBe(404);
    expect(access.listCases).not.toHaveBeenCalled();
    expect(access.select).not.toHaveBeenCalled();
  });
});
