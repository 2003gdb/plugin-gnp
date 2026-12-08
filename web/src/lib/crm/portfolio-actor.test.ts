import { beforeEach, describe, expect, it, vi } from 'vitest';
import { actorFor } from './portfolio-actor';

const session = vi.hoisted(() => ({
  currentAdmin: vi.fn(),
  readAgendaSession: vi.fn(),
}));

vi.mock('server-only', () => ({}));
vi.mock(import('@/lib/admin/admins'), async (importOriginal) => ({
  ...(await importOriginal()),
  currentAdmin: session.currentAdmin,
}));
vi.mock('@/lib/crm/agenda-session', () => ({
  readAgendaSession: session.readAgendaSession,
}));

const viewer = '11111111-1111-4111-8111-111111111111';
const target = '22222222-2222-4222-8222-222222222222';

beforeEach(() => {
  session.currentAdmin.mockReset();
  session.readAgendaSession.mockReset();
});

describe('CRM actor', () => {
  it('allows a named admin to read and denies writes while viewing another account', async () => {
    session.currentAdmin.mockResolvedValue({ id: viewer, role: 'admin' });

    await expect(actorFor(target, 'read')).resolves.toEqual({ agent: target, actor: viewer });
    await expect(actorFor(target, 'write')).resolves.toBeNull();
  });

  it('preserves an owner acting for another account', async () => {
    session.currentAdmin.mockResolvedValue({ id: viewer, role: 'owner' });

    await expect(actorFor(target, 'read')).resolves.toEqual({ agent: target, actor: viewer });
    await expect(actorFor(target, 'write')).resolves.toEqual({ agent: target, actor: viewer });
  });

  it('denies acting for another account without admin authorization', async () => {
    session.currentAdmin.mockResolvedValue(null);

    await expect(actorFor(target, 'read')).resolves.toBeNull();
    await expect(actorFor(target, 'write')).resolves.toBeNull();
  });

  it('uses the verified agent for reads and writes in their own account', async () => {
    session.readAgendaSession.mockResolvedValue({ ok: true, value: { agentId: viewer } });

    await expect(actorFor(undefined, 'read')).resolves.toEqual({ agent: viewer, actor: viewer });
    await expect(actorFor(undefined, 'write')).resolves.toEqual({ agent: viewer, actor: viewer });
    expect(session.currentAdmin).not.toHaveBeenCalled();
  });

  it('denies an invalid target or a missing own session', async () => {
    session.readAgendaSession.mockResolvedValue({ ok: false, error: 'session' });

    await expect(actorFor('invalid', 'read')).resolves.toBeNull();
    expect(session.currentAdmin).not.toHaveBeenCalled();
    await expect(actorFor(undefined, 'write')).resolves.toBeNull();
  });
});
