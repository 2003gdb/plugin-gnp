import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  actorFor: vi.fn(),
  rpc: vi.fn(),
}));

vi.mock('server-only', () => ({}));
vi.mock('@/lib/crm/portfolio-actor', () => ({ actorFor: mocks.actorFor }));
vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({ rpc: mocks.rpc }),
}));

const { mergeVehiclesAction } = await import('./portfolio-actions');

const AGENT_ID = '0193b2c4-0000-7000-8000-000000000001';
const KEEP_ID = '0193b2c4-0000-7000-8000-000000000010';
const DROP_ID = '0193b2c4-0000-7000-8000-000000000011';

beforeEach(() => {
  vi.resetAllMocks();
});

describe('mergeVehiclesAction', () => {
  it('denies unauthorized callers before calling the database', async () => {
    mocks.actorFor.mockResolvedValue(null);
    const res = await mergeVehiclesAction({
      keepId: KEEP_ID,
      dropId: DROP_ID,
      overrides: { vin: '3GMCJ7CE4HL248459' },
    });
    expect(res.ok).toBe(false);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it('rejects merging a vehicle with itself', async () => {
    mocks.actorFor.mockResolvedValue({ agent: AGENT_ID, actor: AGENT_ID });
    const res = await mergeVehiclesAction({
      keepId: KEEP_ID,
      dropId: KEEP_ID,
      overrides: {},
    });
    expect(res.ok).toBe(false);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it('normalizes overrides (e.g. uppercases VIN) and calls merge_vehicles scoped to the agent', async () => {
    mocks.actorFor.mockResolvedValue({ agent: AGENT_ID, actor: AGENT_ID });
    mocks.rpc.mockResolvedValue({
      data: { ok: true, keep_id: KEEP_ID, drop_id: DROP_ID, moved_policies: 1 },
      error: null,
    });

    const res = await mergeVehiclesAction({
      keepId: KEEP_ID,
      dropId: DROP_ID,
      overrides: { vin: '3gmcj7ce4hl248459' },
    });

    expect(mocks.rpc).toHaveBeenCalledWith('merge_vehicles', {
      p_agent: AGENT_ID,
      p_actor: AGENT_ID,
      p_keep_id: KEEP_ID,
      p_drop_id: DROP_ID,
      p_overrides: { vin: '3GMCJ7CE4HL248459' },
    });
    expect(res).toEqual({ ok: true, keepId: KEEP_ID, movedPolicies: 1 });
  });
});
