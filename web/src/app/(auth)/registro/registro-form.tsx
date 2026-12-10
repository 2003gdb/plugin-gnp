'use client';

import Link from 'next/link';
import { useActionState, useState } from 'react';
import type { JSX } from 'react';
import { signUp } from '@/app/actions/auth';
import type { SignUpResult } from '@/app/actions/auth';
import { ErrorText, Field } from '@/components/ui';
import { SubmitButton } from '@/components/onboarding/submit-button';

function SignUpError({
  state,
  email,
}: {
  state: SignUpResult | null;
  email: string;
}): JSX.Element | null {
  if (state === null || state.ok) return null;
  if (!('code' in state)) return <ErrorText>{state.error}</ErrorText>;
  const trimmed = email.trim();
  const recoveryHref =
    trimmed === '' ? '/recuperar' : `/recuperar?email=${encodeURIComponent(trimmed)}`;
  return (
    <ErrorText>
      Ese correo ya tiene cuenta.{' '}
      <Link href="/entrar" className="font-medium underline">
        Entrar
      </Link>{' '}
      o{' '}
      <Link href={recoveryHref} className="font-medium underline">
        recuperar contraseña
      </Link>
      .
    </ErrorText>
  );
}

export function RegistroForm(): JSX.Element {
  const [state, formAction] = useActionState<SignUpResult | null, FormData>(signUp, null);
  // Controlled so name and email survive an error (React resets uncontrolled fields after the action).
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');

  return (
    <form action={formAction} className="space-y-4">
      <Field
        label="Nombre"
        name="name"
        autoComplete="name"
        placeholder="Tu nombre"
        required
        value={name}
        onChange={(e) => {
          setName(e.target.value);
        }}
      />
      <Field
        label="Correo"
        name="email"
        type="email"
        autoComplete="email"
        inputMode="email"
        placeholder="nombre@ejemplo.com"
        required
        value={email}
        onChange={(e) => {
          setEmail(e.target.value);
        }}
      />
      <Field
        label="Contraseña"
        name="password"
        type="password"
        autoComplete="new-password"
        placeholder="Mínimo 6 caracteres"
        minLength={6}
        required
      />
      <SignUpError state={state} email={email} />
      <div className="pt-1">
        <SubmitButton pendingLabel="Creando cuenta...">Crear cuenta</SubmitButton>
      </div>
    </form>
  );
}
