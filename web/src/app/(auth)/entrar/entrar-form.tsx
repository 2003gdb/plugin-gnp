'use client';

import { useActionState, useState } from 'react';
import type { JSX } from 'react';
import { signIn } from '@/app/actions/auth';
import { ErrorText, Field } from '@/components/ui';
import { SubmitButton } from '@/components/onboarding/submit-button';
import type { ActionResult } from '@/types';

export function EntrarForm(): JSX.Element {
  const [state, formAction] = useActionState<ActionResult | null, FormData>(signIn, null);
  // Controlled so the email survives an error (React resets uncontrolled fields after the action).
  const [email, setEmail] = useState('');

  return (
    <form action={formAction} className="space-y-4">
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
        autoComplete="current-password"
        required
      />
      <ErrorText>{state !== null && !state.ok ? state.error : null}</ErrorText>
      <SubmitButton pendingLabel="Entrando...">Entrar</SubmitButton>
    </form>
  );
}
