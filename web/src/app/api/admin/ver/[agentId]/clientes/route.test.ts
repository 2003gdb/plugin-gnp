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
    from: () => ({ select: access.select, upsert: access.upsert }),
  }),
}));

const adminId = '11111111-1111-4111-8111-111111111111';
const agentId = '22222222-2222-4222-8222-222222222222';
const linked = {
  id: '33333333-3333-4333-8333-333333333333',
  wa_id: '2025550101',
  name: 'Existing test contact',
  client_type: 'prospecto',
  insurers: [],
};
const newPhone = '2025550102';

function loadQueue() {
  return GET(new NextRequest(`http://localhost/api/admin/ver/${agentId}/clientes?atender=todas`), {
    params: Promise.resolve({ agentId }),
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  access.listCases.mockResolvedValue({
    ok: true,
    value: [linked.wa_id, newPhone].map((customer_whatsapp) => ({
      crm_stage: 'requiere_agente',
      situation: 'ended',
      last_customer_message_at: null,
      customer_whatsapp,
    })),
  });
  access.select.mockReturnValue({
    eq: () => ({ or: () => Promise.resolve({ data: [linked], error: null }) }),
  });
  access.upsert.mockResolvedValue({ error: null });
});

describe('viewed attention queue', () => {
  it('returns counts and existing rows without creating prospects for a named admin', async () => {
    access.currentAdmin.mockResolvedValue({ id: adminId, role: 'admin' });

    const response = await loadQueue();
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      rows: [{ id: linked.id }],
      attention: { counts: { te_busca: 2 }, addedProspects: false },
    });
    expect(access.select).toHaveBeenCalledOnce();
    expect(access.upsert).not.toHaveBeenCalled();
  });

  it('preserves creation of missing prospects for the owner', async () => {
    access.currentAdmin.mockResolvedValue({ id: adminId, role: 'owner' });

    const response = await loadQueue();
    expect(response.status).toBe(200);
    expect(access.upsert).toHaveBeenCalledExactlyOnceWith(
      [{ agent_id: agentId, wa_id: newPhone, name: '', client_type: 'prospecto' }],
      { onConflict: 'agent_id,wa_id', ignoreDuplicates: true },
    );
  });
});
