'use client';

import { useActionState, useState } from 'react';
import type { JSX } from 'react';
import { signUp } from '@/app/actions/auth';
import { ErrorText, Field } from '@/components/ui';
import { SubmitButton } from '@/components/onboarding/submit-button';
import type { ActionResult } from '@/types';

export function RegistroForm(): JSX.Element {
  const [state, formAction] = useActionState<ActionResult | null, FormData>(signUp, null);
  // Controlled so name and email survive an error (React resets uncontrolled fields after the action).
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');

  return (
    <form action={formAction} className="space-y-4">
      <Field
        label="Nombre"
        name="name"
        autoComplete="name"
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
        minLength={6}
        required
      />
      <ErrorText>{state !== null && !state.ok ? state.error : null}</ErrorText>
      <SubmitButton pendingLabel="Creando cuenta...">Crear cuenta</SubmitButton>
    </form>
  );
}
