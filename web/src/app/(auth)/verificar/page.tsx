import type { JSX } from 'react';
import { redirect } from 'next/navigation';
import { Narrow } from '@/components/ui';
import { requireAgent } from '@/lib/auth';
import { portalRequiresMfa } from '@/platform/config/portal-mfa';
import { createClient } from '@/lib/supabase/server';
import { VerificationForm } from './verification-form';

export default async function VerifyPage(): Promise<JSX.Element> {
  await requireAgent();
  if (!portalRequiresMfa()) redirect('/clientes');
  const client = await createClient();
  const { data, error } = await client.auth.mfa.getAuthenticatorAssuranceLevel();
  if (error === null && data.currentLevel === 'aal2') redirect('/clientes');
  return (
    <Narrow>
      <h1 className="text-2xl font-semibold">Verifica tu sesión</h1>
      <p>Para abrir los expedientes, confirma el código de tu aplicación de autenticación.</p>
      <VerificationForm />
    </Narrow>
  );
}
