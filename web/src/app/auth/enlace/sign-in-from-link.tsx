'use client';

// Supabase sends the session in the link's #fragment, which only the browser can read. Keep it,
// then open the portal; the proxy sends an account on a temporary password to choose its own.
import Link from 'next/link';
import { useEffect, useState, type JSX } from 'react';
import { createClient } from '@/lib/supabase/client';

function tokensFromHash(hash: string): { access_token: string; refresh_token: string } | null {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  const access = params.get('access_token');
  const refresh = params.get('refresh_token');
  return access !== null && refresh !== null
    ? { access_token: access, refresh_token: refresh }
    : null;
}

async function signIn(hash: string): Promise<boolean> {
  const tokens = tokensFromHash(hash);
  if (tokens === null) return false;
  const { error } = await createClient().auth.setSession(tokens);
  return error === null;
}

export function SignInFromLink(): JSX.Element {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    void signIn(window.location.hash).then((ok) => {
      if (ok) window.location.replace('/clientes');
      else setFailed(true);
    });
  }, []);

  if (!failed) return <p className="text-sm text-neutral-500">Un momento…</p>;
  return (
    <p className="text-sm text-neutral-700">
      El enlace ya no sirve.{' '}
      <Link href="/entrar" className="font-medium underline underline-offset-2">
        Entra con tu correo y contraseña
      </Link>
      .
    </p>
  );
}
