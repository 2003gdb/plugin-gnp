import Link from 'next/link';
import type { JSX } from 'react';
import { AuthCard } from '@/components/auth/auth-card';
import { RegistroForm } from './registro-form';

export default function RegistroPage(): JSX.Element {
  return (
    <AuthCard
      title="Crea tu cuenta"
      footer={
        <p>
          ¿Ya tienes cuenta?{' '}
          <Link href="/entrar" className="font-medium text-neutral-900 hover:underline">
            Entrar
          </Link>
        </p>
      }
    >
      <RegistroForm />
    </AuthCard>
  );
}
