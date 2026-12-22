import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPortfolioAccount, removePortfolioAccount } from './accounts';

const mocks = vi.hoisted(() => ({
  session: vi.fn<() => Promise<{ userId: string; agentId: string } | null>>(),
  createUser: vi.fn(),
  deleteUser: vi.fn(),
  member: vi.fn(),
  signInWithOtp: vi.fn(),
  invite: vi.fn(),
  dropInvite: vi.fn(),
}));

vi.mock('@/lib/auth', () => ({ currentSession: mocks.session }));
vi.mock('@/lib/env', () => ({
  appUrl: () => 'https://portal.example',
  supabaseUrl: () => 'https://test.supabase.co',
  supabasePublishableKey: () => 'publishable',
}));
vi.mock('@/platform/logger', () => ({ logger: { error: vi.fn() } }));
vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({ auth: { signInWithOtp: mocks.signInWithOtp } }),
}));
vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    auth: { admin: { createUser: mocks.createUser, deleteUser: mocks.deleteUser } },
    from: () => ({
      select: () => ({ eq: () => ({ eq: () => ({ maybeSingle: mocks.member }) }) }),
      upsert: mocks.invite,
      delete: () => ({ eq: mocks.dropInvite }),
    }),
  }),
}));

const owner = { userId: 'agent-1', agentId: 'agent-1' };
const member = { userId: 'member-1', agentId: 'agent-1' };

beforeEach(() => {
  vi.clearAllMocks();
  mocks.session.mockResolvedValue(owner);
  mocks.createUser.mockResolvedValue({ data: { user: { id: 'new-1' } }, error: null });
  mocks.signInWithOtp.mockResolvedValue({ error: null });
  mocks.member.mockResolvedValue({ data: { user_id: 'member-1' }, error: null });
  mocks.deleteUser.mockResolvedValue({ error: null });
  mocks.invite.mockResolvedValue({ error: null });
  mocks.dropInvite.mockResolvedValue({ error: null });
});

describe('createPortfolioAccount', () => {
  it('creates a login tied to the admin portfolio with a temporary password and emails a link', async () => {
    const result = await createPortfolioAccount({ name: ' Ana López ', email: 'Ana@Correo.com ' });
    expect(result.ok).toBe(true);
    if (!result.ok || result.data === undefined) return;
    expect(result.data.account).toEqual({
      id: 'new-1',
      name: 'Ana López',
      email: 'ana@correo.com',
      admin: false,
    });
    expect(result.data.tempPassword).toMatch(/^[a-zA-Z2-9]{12}$/);
    expect(result.data.emailSent).toBe(true);
    expect(mocks.invite).toHaveBeenCalledWith(
      { email: 'ana@correo.com', agent_id: 'agent-1', name: 'Ana López' },
      { onConflict: 'email' },
    );
    expect(mocks.createUser).toHaveBeenCalledWith({
      email: 'ana@correo.com',
      password: result.data.tempPassword,
      email_confirm: true,
      user_metadata: { name: 'Ana López', temp_password: result.data.tempPassword },
      app_metadata: { portfolio_agent_id: 'agent-1', must_change_password: true },
    });
    expect(mocks.signInWithOtp).toHaveBeenCalledWith({
      email: 'ana@correo.com',
      options: { shouldCreateUser: false, emailRedirectTo: 'https://portal.example/auth/enlace' },
    });
  });

  it('still returns the access when the email fails, so the admin can share it', async () => {
    mocks.signInWithOtp.mockResolvedValue({ error: { code: 'over_email_send_rate_limit' } });
    const result = await createPortfolioAccount({ name: 'Ana', email: 'ana@correo.com' });
    expect(result.ok && result.data?.emailSent).toBe(false);
  });

  it('only lets the portfolio admin add accounts', async () => {
    mocks.session.mockResolvedValue(member);
    const result = await createPortfolioAccount({ name: 'Ana', email: 'ana@correo.com' });
    expect(result).toEqual({ ok: false, error: 'Solo el administrador puede cambiar las cuentas.' });
    expect(mocks.createUser).not.toHaveBeenCalled();
  });

  it('explains an email that already has an account', async () => {
    mocks.createUser.mockResolvedValue({ data: { user: null }, error: { code: 'email_exists' } });
    const result = await createPortfolioAccount({ name: 'Ana', email: 'ana@correo.com' });
    expect(result).toEqual({ ok: false, error: 'Ese correo ya tiene acceso.' });
    expect(mocks.dropInvite).toHaveBeenCalledWith('email', 'ana@correo.com');
  });

  it('rejects an empty name or a malformed email before creating anything', async () => {
    expect(await createPortfolioAccount({ name: ' ', email: 'ana@correo.com' })).toEqual({
      ok: false,
      error: 'Escribe su nombre.',
    });
    expect(await createPortfolioAccount({ name: 'Ana', email: 'ana@' })).toEqual({
      ok: false,
      error: 'Revisa el correo.',
    });
    expect(mocks.createUser).not.toHaveBeenCalled();
  });
});

describe('removePortfolioAccount', () => {
  it('deletes the login of an account in the admin portfolio', async () => {
    expect(await removePortfolioAccount('member-1')).toEqual({ ok: true });
    expect(mocks.deleteUser).toHaveBeenCalledWith('member-1');
  });

  it('refuses accounts outside the portfolio and non-admins', async () => {
    mocks.member.mockResolvedValue({ data: null, error: null });
    expect((await removePortfolioAccount('stranger')).ok).toBe(false);
    mocks.session.mockResolvedValue(member);
    expect((await removePortfolioAccount('member-1')).ok).toBe(false);
    expect(mocks.deleteUser).not.toHaveBeenCalled();
  });
});
