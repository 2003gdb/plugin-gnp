import { redirect } from 'next/navigation';
import type { JSX } from 'react';
import { AuthCard } from '@/components/auth/auth-card';
import { createClient } from '@/lib/supabase/server';
import { NuevaContrasenaForm } from './nueva-contrasena-form';

export default async function NuevaContrasenaPage(): Promise<JSX.Element> {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims.sub;
  if (userId === undefined || userId === '') {
    redirect('/recuperar?aviso=link');
  }

  return (
    <AuthCard title="Nueva contraseña" subtitle="Elige una contraseña nueva para tu cuenta.">
      <NuevaContrasenaForm />
    </AuthCard>
  );
}
