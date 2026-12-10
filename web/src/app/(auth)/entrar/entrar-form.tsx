'use client';

import Link from 'next/link';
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
  const trimmed = email.trim();
  const recoveryHref =
    trimmed === '' ? '/recuperar' : `/recuperar?email=${encodeURIComponent(trimmed)}`;

  return (
    <form action={formAction} className="space-y-4">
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
        labelRight={
          <Link
            href={recoveryHref}
            className="text-[13px] font-medium text-neutral-600 underline decoration-neutral-300 underline-offset-2 transition-colors hover:text-neutral-900 hover:decoration-neutral-900"
          >
            ¿Olvidaste tu contraseña?
          </Link>
        }
        name="password"
        type="password"
        autoComplete="current-password"
        placeholder="••••••••"
        required
      />
      <ErrorText>{state !== null && !state.ok ? state.error : null}</ErrorText>
      <div className="pt-1">
        <SubmitButton pendingLabel="Entrando...">Entrar</SubmitButton>
      </div>
    </form>
  );
}
