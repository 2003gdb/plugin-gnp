import Link from 'next/link';
import type { JSX } from 'react';
import { AuthCard } from '@/components/auth/auth-card';
import { ErrorText } from '@/components/ui';
import { EntrarForm } from './entrar-form';

export default async function EntrarPage({
  searchParams,
}: PageProps<'/entrar'>): Promise<JSX.Element> {
  const { aviso } = await searchParams;
  return (
    <AuthCard
      title="Entrar"
      footer={
        <p>
          ¿No tienes cuenta?{' '}
          <Link href="/registro" className="font-medium text-neutral-900 hover:underline">
            Crear cuenta
          </Link>
        </p>
      }
    >
      {aviso === 'link' ? (
        <ErrorText>Ese link ya no sirve. Entra con tu correo y contraseña.</ErrorText>
      ) : null}
      <EntrarForm />
    </AuthCard>
  );
}
