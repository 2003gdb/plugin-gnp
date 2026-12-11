import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  actorFor: vi.fn(),
  nullableRpc: vi.fn(),
  createAdminClient: vi.fn(() => ({ __mock: true })),
}));

vi.mock('server-only', () => ({}));
vi.mock('@/lib/crm/portfolio-actor', () => ({ actorFor: mocks.actorFor }));
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: mocks.createAdminClient }));
vi.mock('@/lib/supabase/nullable-rpc', () => ({ nullableRpc: mocks.nullableRpc }));

const { setFollowupStatusAction } = await import('./carrier-actions');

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
