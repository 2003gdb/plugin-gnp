import { beforeEach, describe, expect, it, vi } from 'vitest';
import { requestPasswordReset, signIn, signUp, updatePassword } from './auth';

const mocks = vi.hoisted(() => ({
  redirect: vi.fn<(url: string) => never>((url) => {
    throw new Error(`REDIRECT:${url}`);
  }),
  signUp: vi.fn(),
  signInWithPassword: vi.fn(),
  resetPasswordForEmail: vi.fn(),
  updateUser: vi.fn(),
  getClaims: vi.fn(),
  refreshSession: vi.fn(),
  updateUserById: vi.fn(),
  loggerError: vi.fn(),
}));

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({ auth: { admin: { updateUserById: mocks.updateUserById } } }),
}));

vi.mock('next/navigation', () => ({
  redirect: mocks.redirect,
}));

vi.mock('@/lib/env', () => ({
  appUrl: () => 'https://portal.example',
}));

vi.mock('@/lib/supabase/server', () => ({
  createClient: () =>
    Promise.resolve({
      auth: {
        signUp: mocks.signUp,
        signInWithPassword: mocks.signInWithPassword,
        resetPasswordForEmail: mocks.resetPasswordForEmail,
        updateUser: mocks.updateUser,
        getClaims: mocks.getClaims,
        refreshSession: mocks.refreshSession,
      },
    }),
}));

vi.mock('@/platform/logger', () => ({
  logger: { error: mocks.loggerError },
}));

function makeForm(fields: Record<string, string>): FormData {
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) form.set(k, v);
  return form;
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('signUp', () => {
  it('shows an already-exists error when Supabase hides a duplicate email behind identities: []', async () => {
    mocks.signUp.mockResolvedValue({
      data: { user: { id: 'fake-id', identities: [] }, session: null },
      error: null,
    });

    const result = await signUp(
      null,
      makeForm({ name: 'César', email: 'cesar@example.com', password: 'secret123' }),
    );

    expect(result).toEqual({
      ok: false,
      error: 'Ese correo ya tiene cuenta.',
      code: 'email_exists',
    });
    expect(mocks.redirect).not.toHaveBeenCalled();
  });

  it('shows an already-exists error when Supabase returns user_already_exists', async () => {
    mocks.signUp.mockResolvedValue({
      data: { user: null, session: null },
      error: { code: 'user_already_exists' },
    });

    const result = await signUp(
      null,
      makeForm({ name: 'César', email: 'cesar@example.com', password: 'secret123' }),
    );

    expect(result).toEqual({
      ok: false,
      error: 'Ese correo ya tiene cuenta.',
      code: 'email_exists',
    });
  });

  it('redirects to /confirma-correo for a new user waiting for email confirmation', async () => {
    mocks.signUp.mockResolvedValue({
      data: { user: { id: 'real-id', identities: [{ id: 'id-1' }] }, session: null },
      error: null,
    });

    await expect(
      signUp(null, makeForm({ name: 'César', email: 'nuevo@example.com', password: 'secret123' })),
    ).rejects.toThrow('REDIRECT:/confirma-correo');
  });
});

describe('signIn', () => {
  it('maps common Supabase sign-in errors to clear messages', async () => {
    mocks.signInWithPassword.mockResolvedValueOnce({ error: { code: 'invalid_credentials' } });
    expect(await signIn(null, makeForm({ email: 'a@example.com', password: 'wrong' }))).toEqual({
      ok: false,
      error: 'Correo o contraseña incorrectos.',
    });

    mocks.signInWithPassword.mockResolvedValueOnce({ error: { code: 'email_not_confirmed' } });
    expect(await signIn(null, makeForm({ email: 'a@example.com', password: 'secret' }))).toEqual({
      ok: false,
      error: 'Primero confirma tu correo con el link que te enviamos.',
    });

    mocks.signInWithPassword.mockResolvedValueOnce({
      error: { code: 'over_request_rate_limit' },
    });
    expect(await signIn(null, makeForm({ email: 'a@example.com', password: 'secret' }))).toEqual({
      ok: false,
      error: 'Demasiados intentos. Espera un momento.',
    });

    mocks.signInWithPassword.mockResolvedValueOnce({ error: { code: 'user_banned' } });
    expect(await signIn(null, makeForm({ email: 'a@example.com', password: 'secret' }))).toEqual({
      ok: false,
      error: 'Esta cuenta está desactivada. Avisa al administrador.',
    });
  });
});

describe('requestPasswordReset', () => {
  it('validates that an email is provided', async () => {
    expect(await requestPasswordReset(null, makeForm({ email: '   ' }))).toEqual({
      ok: false,
      error: 'Escribe tu correo.',
    });
    expect(mocks.resetPasswordForEmail).not.toHaveBeenCalled();
  });

  it('sends the recovery email pointing to /auth/confirm?next=/nueva-contrasena', async () => {
    mocks.resetPasswordForEmail.mockResolvedValue({ error: null });

    const result = await requestPasswordReset(null, makeForm({ email: 'Cesar@Example.com ' }));

    expect(result).toEqual({ ok: true });
    expect(mocks.resetPasswordForEmail).toHaveBeenCalledWith('cesar@example.com', {
      redirectTo: 'https://portal.example/auth/confirm?next=/nueva-contrasena',
    });
  });

  it('surfaces rate limit errors cleanly', async () => {
    mocks.resetPasswordForEmail.mockResolvedValue({
      error: { code: 'over_email_send_rate_limit' },
    });

    expect(await requestPasswordReset(null, makeForm({ email: 'cesar@example.com' }))).toEqual({
      ok: false,
      error: 'Demasiados intentos. Espera un momento.',
    });
  });
});

describe('updatePassword', () => {
  it('rejects mismatched passwords before touching Supabase', async () => {
    const result = await updatePassword(
      null,
      makeForm({ password: 'newpassword1', confirmPassword: 'newpassword2' }),
    );
    expect(result).toEqual({ ok: false, error: 'Las contraseñas no coinciden.' });
    expect(mocks.updateUser).not.toHaveBeenCalled();
  });

  it('returns an expired-link error when there is no active session', async () => {
    mocks.getClaims.mockResolvedValue({ data: null });

    const result = await updatePassword(
      null,
      makeForm({ password: 'newpassword1', confirmPassword: 'newpassword1' }),
    );
    expect(result).toEqual({
      ok: false,
      error: 'Tu link expiró. Pide uno nuevo para cambiar tu contraseña.',
    });
  });

  it('maps same_password error clearly', async () => {
    mocks.getClaims.mockResolvedValue({ data: { claims: { sub: 'agent-1' } } });
    mocks.updateUser.mockResolvedValue({ error: { code: 'same_password' } });

    const result = await updatePassword(
      null,
      makeForm({ password: 'oldpassword', confirmPassword: 'oldpassword' }),
    );
    expect(result).toEqual({ ok: false, error: 'Usa una contraseña diferente a la anterior.' });
  });

  it('redirects to /clientes after updating the password', async () => {
    mocks.getClaims.mockResolvedValue({ data: { claims: { sub: 'agent-1' } } });
    mocks.updateUser.mockResolvedValue({ error: null });

    await expect(
      updatePassword(null, makeForm({ password: 'newpassword1', confirmPassword: 'newpassword1' })),
    ).rejects.toThrow('REDIRECT:/clientes');
  });

  it('clears the temporary-password flag once an added account sets its own password', async () => {
    mocks.getClaims.mockResolvedValue({
      data: { claims: { sub: 'member-1', app_metadata: { must_change_password: true } } },
    });
    mocks.updateUser.mockResolvedValue({ error: null });
    mocks.updateUserById.mockResolvedValue({ error: null });

    await expect(
      updatePassword(null, makeForm({ password: 'newpassword1', confirmPassword: 'newpassword1' })),
    ).rejects.toThrow('REDIRECT:/clientes');
    expect(mocks.updateUserById).toHaveBeenCalledWith('member-1', {
      app_metadata: { must_change_password: false },
      user_metadata: { temp_password: null },
    });
    expect(mocks.refreshSession).toHaveBeenCalled();
  });
});
