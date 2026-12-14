import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  rpc: vi.fn(),
  actorFor: vi.fn(),
  nullableRpc: vi.fn(),
  createAdminClient: vi.fn(() => ({ __mock: true, rpc: mocks.rpc })),
}));

vi.mock('server-only', () => ({}));
vi.mock('@/lib/crm/portfolio-actor', () => ({ actorFor: mocks.actorFor }));
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: mocks.createAdminClient }));
vi.mock('@/lib/supabase/nullable-rpc', () => ({ nullableRpc: mocks.nullableRpc }));

const { rollbackCarrierUploadsAction, setFollowupStatusAction } = await import('./carrier-actions');

const AGENT_ID = '0193b2c4-0000-7000-8000-000000000001';
const CONTACT_ID = '0193b2c4-0000-7000-8000-000000000002';
const POLICY_ID = '0193b2c4-0000-7000-8000-000000000003';

beforeEach(() => {
  vi.resetAllMocks();
});

describe('setFollowupStatusAction', () => {
  it('denies unauthenticated or unauthorized actors before touching the database', async () => {
    mocks.actorFor.mockResolvedValue(null);
    const res = await setFollowupStatusAction({
      contactId: CONTACT_ID,
      policyId: POLICY_ID,
      itemKey: 'rechazo:POL-1:FOL-1',
      reason: 'rechazo',
      status: 'contactado',
    });
    expect(res).toEqual({
      ok: false,
      code: 'denied',
      error: 'No tienes permiso para actualizar este seguimiento.',
    });
    expect(mocks.nullableRpc).not.toHaveBeenCalled();
  });

  it('rejects invalid payloads without calling the RPC', async () => {
    mocks.actorFor.mockResolvedValue({ agent: AGENT_ID, actor: AGENT_ID });
    const res = await setFollowupStatusAction({
      contactId: 'not-a-uuid',
      itemKey: '',
      reason: 'rechazo',
      status: 'contactado',
    });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.code).toBe('invalid');
    expect(mocks.nullableRpc).not.toHaveBeenCalled();
  });

  it('persists contactado and atendido transitions scoped to the authenticated agent', async () => {
    mocks.actorFor.mockResolvedValue({ agent: AGENT_ID, actor: AGENT_ID });
    mocks.nullableRpc.mockResolvedValue({
      data: {
        ok: true,
        status: 'atendido',
        item_key: 'rechazo:POL-1:FOL-1',
        contacted_at: '2026-12-10T10:00:00Z',
        resolved_at: '2026-12-10T11:00:00Z',
        snooze_until: null,
      },
      error: null,
    });

    const res = await setFollowupStatusAction({
      contactId: CONTACT_ID,
      policyId: POLICY_ID,
      itemKey: 'rechazo:POL-1:FOL-1',
      reason: 'rechazo',
      status: 'atendido',
    });

    expect(mocks.nullableRpc).toHaveBeenCalledWith(
      expect.anything(),
      'set_client_followup_status',
      {
        p_agent: AGENT_ID,
        p_actor: AGENT_ID,
        p_contact_id: CONTACT_ID,
        p_policy_id: POLICY_ID,
        p_item_key: 'rechazo:POL-1:FOL-1',
        p_reason: 'rechazo',
        p_status: 'atendido',
        p_note: null,
      },
    );
    expect(res).toEqual({
      ok: true,
      status: 'atendido',
      itemKey: 'rechazo:POL-1:FOL-1',
      contactedAt: '2026-12-10T10:00:00Z',
      resolvedAt: '2026-12-10T11:00:00Z',
      snoozeUntil: null,
    });
  });
});

const UPLOAD_A = '0193b2c4-0000-7000-8000-000000000010';
const UPLOAD_B = '0193b2c4-0000-7000-8000-000000000011';

describe('rollbackCarrierUploadsAction', () => {
  it('denies unauthorized actors', async () => {
    mocks.actorFor.mockResolvedValue(null);
    const res = await rollbackCarrierUploadsAction([UPLOAD_A]);
    expect(res).toMatchObject({ ok: false, code: 'denied' });
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it('rejects empty or malformed ids', async () => {
    mocks.actorFor.mockResolvedValue({ agent: AGENT_ID, actor: AGENT_ID });
    expect(await rollbackCarrierUploadsAction([])).toMatchObject({ ok: false, code: 'invalid' });
    expect(await rollbackCarrierUploadsAction(['nope'])).toMatchObject({
      ok: false,
      code: 'invalid',
    });
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it('calls rollback_carrier_upload once per upload and adds the results', async () => {
    mocks.actorFor.mockResolvedValue({ agent: AGENT_ID, actor: AGENT_ID });
    mocks.rpc
      .mockResolvedValueOnce({
        data: { rolled_back: true, upload_id: UPLOAD_A, deleted_policies: 2, deleted_contacts: 1 },
        error: null,
      })
      .mockResolvedValueOnce({
        data: { rolled_back: false, upload_id: UPLOAD_B, deleted_policies: 0, deleted_contacts: 0 },
        error: null,
      });
    const res = await rollbackCarrierUploadsAction([UPLOAD_A, UPLOAD_B]);
    expect(mocks.rpc).toHaveBeenNthCalledWith(1, 'rollback_carrier_upload', {
      p_agent: AGENT_ID,
      p_actor: AGENT_ID,
      p_upload_id: UPLOAD_A,
    });
    expect(res).toEqual({ ok: true, rolledBackCount: 1, deletedPolicies: 2, deletedContacts: 1 });
  });

  it('fails when an RPC errors, without leaking details', async () => {
    mocks.actorFor.mockResolvedValue({ agent: AGENT_ID, actor: AGENT_ID });
    mocks.rpc.mockResolvedValue({ data: null, error: { code: 'XX000', message: 'Ana Pérez' } });
    const res = await rollbackCarrierUploadsAction([UPLOAD_A]);
    expect(res).toEqual({
      ok: false,
      code: 'error',
      error: 'No se pudo deshacer la carga. Intenta de nuevo.',
    });
  });
});
