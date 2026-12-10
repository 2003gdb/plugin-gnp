'use client';

import { useActionState } from 'react';
import type { JSX } from 'react';
import { updatePassword } from '@/app/actions/auth';
import { ErrorText, Field } from '@/components/ui';
import { SubmitButton } from '@/components/onboarding/submit-button';
import type { ActionResult } from '@/types';

export function NuevaContrasenaForm(): JSX.Element {
  const [state, formAction] = useActionState<ActionResult | null, FormData>(updatePassword, null);

  return (
    <form action={formAction} className="space-y-4">
      <Field
        label="Nueva contraseña"
        name="password"
        type="password"
        autoComplete="new-password"
        placeholder="Mínimo 6 caracteres"
        minLength={6}
        required
      />
      <Field
        label="Confirmar contraseña"
        name="confirmPassword"
        type="password"
        autoComplete="new-password"
        placeholder="Repite tu contraseña"
        minLength={6}
        required
      />
      <ErrorText>{state !== null && !state.ok ? state.error : null}</ErrorText>
      <div className="pt-1">
        <SubmitButton pendingLabel="Guardando...">Guardar contraseña</SubmitButton>
      </div>
    </form>
  );
}
