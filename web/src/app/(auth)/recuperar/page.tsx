import Link from 'next/link';
import type { JSX } from 'react';
import { AuthCard } from '@/components/auth/auth-card';
import { ErrorText } from '@/components/ui';
import { RecuperarForm } from './recuperar-form';

export default async function RecuperarPage({
  searchParams,
}: PageProps<'/recuperar'>): Promise<JSX.Element> {
  const { aviso, email } = await searchParams;
  const initialEmail = typeof email === 'string' ? email : '';
  return (
    <AuthCard
      title="Recuperar contraseña"
      subtitle="Te enviaremos un link a tu correo para crear una nueva."
      footer={
        <Link href="/entrar" className="font-medium text-neutral-900 hover:underline">
          Volver a entrar
        </Link>
      }
    >
      {aviso === 'link' ? (
        <ErrorText>Ese link expiró o ya se usó. Pide uno nuevo.</ErrorText>
      ) : null}
      <RecuperarForm initialEmail={initialEmail} />
    </AuthCard>
  );
}
