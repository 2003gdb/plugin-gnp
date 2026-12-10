import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GET } from './route';

const mocks = vi.hoisted(() => ({
  verifyOtp: vi.fn(),
  exchangeCodeForSession: vi.fn(),
  loggerError: vi.fn(),
}));

vi.mock('@/lib/supabase/server', () => ({
  createClient: () =>
    Promise.resolve({
      auth: {
        verifyOtp: mocks.verifyOtp,
        exchangeCodeForSession: mocks.exchangeCodeForSession,
      },
    }),
}));

vi.mock('@/platform/logger', () => ({
  logger: { error: mocks.loggerError },
}));

beforeEach(() => {
  vi.clearAllMocks();
});

describe('GET /auth/confirm', () => {
  it('routes a recovery token_hash link to /nueva-contrasena by default', async () => {
    mocks.verifyOtp.mockResolvedValue({ error: null });
    const response = await GET(
      new NextRequest('https://portal.example/auth/confirm?token_hash=abc&type=recovery'),
    );
    expect(mocks.verifyOtp).toHaveBeenCalledWith({ type: 'recovery', token_hash: 'abc' });
    expect(response.headers.get('location')).toBe('https://portal.example/nueva-contrasena');
  });

  it('sends expired recovery links back to /recuperar?aviso=link', async () => {
    mocks.exchangeCodeForSession.mockResolvedValue({ error: new Error('expired') });
    const response = await GET(
      new NextRequest('https://portal.example/auth/confirm?code=bad&next=%2Fnueva-contrasena'),
    );
    expect(response.headers.get('location')).toBe('https://portal.example/recuperar?aviso=link');
  });

  it('handles Supabase error query params on recovery links', async () => {
    const response = await GET(
      new NextRequest(
        'https://portal.example/auth/confirm?error=access_denied&error_code=otp_expired&next=%2Fnueva-contrasena',
      ),
    );
    expect(mocks.verifyOtp).not.toHaveBeenCalled();
    expect(mocks.exchangeCodeForSession).not.toHaveBeenCalled();
    expect(response.headers.get('location')).toBe('https://portal.example/recuperar?aviso=link');
  });

  it('sends failed signup links back to /entrar?aviso=link', async () => {
    mocks.exchangeCodeForSession.mockResolvedValue({ error: new Error('expired') });
    const response = await GET(
      new NextRequest('https://portal.example/auth/confirm?code=bad&next=%2Fbienvenida'),
    );
    expect(response.headers.get('location')).toBe('https://portal.example/entrar?aviso=link');
  });
});
