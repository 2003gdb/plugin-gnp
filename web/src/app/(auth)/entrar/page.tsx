import Link from 'next/link';
import type { JSX } from 'react';
import { ErrorText, Narrow } from '@/components/ui';
import { EntrarForm } from './entrar-form';

export default async function EntrarPage({
  searchParams,
}: PageProps<'/entrar'>): Promise<JSX.Element> {
  const { aviso } = await searchParams;
  return (
    <Narrow>
      <h1 className="text-2xl font-semibold">Entrar</h1>
      {aviso === 'link' ? (
        <ErrorText>Ese link ya no sirve. Entra con tu correo y contraseña.</ErrorText>
      ) : null}
      <EntrarForm />
      <p className="text-center text-sm text-neutral-600">
        ¿No tienes cuenta?{' '}
        <Link href="/registro" className="font-medium text-neutral-900 underline">
          Crear cuenta
        </Link>
      </p>
    </Narrow>
  );
}
