import Link from 'next/link';
import type { JSX } from 'react';
import { Narrow } from '@/components/ui';
import { RegistroForm } from './registro-form';

export default function RegistroPage(): JSX.Element {
  return (
    <Narrow>
      <h1 className="text-2xl font-semibold">Crea tu cuenta</h1>
      <RegistroForm />
      <p className="text-center text-sm text-neutral-600">
        ¿Ya tienes cuenta?{' '}
        <Link href="/entrar" className="font-medium text-neutral-900 underline">
          Entrar
        </Link>
      </p>
    </Narrow>
  );
}
