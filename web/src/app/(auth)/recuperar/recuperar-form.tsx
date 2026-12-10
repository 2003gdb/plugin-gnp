'use client';

import { useActionState, useState } from 'react';
import type { JSX } from 'react';
import { requestPasswordReset } from '@/app/actions/auth';
import { ErrorText, Field, LinkButton } from '@/components/ui';
import { SubmitButton } from '@/components/onboarding/submit-button';
import type { ActionResult } from '@/types';

export function RecuperarForm({ initialEmail = '' }: { initialEmail?: string }): JSX.Element {
  const [state, formAction] = useActionState<ActionResult | null, FormData>(
    requestPasswordReset,
    null,
  );
  // Controlled so the email survives an error and can be shown in the confirmation message.
  const [email, setEmail] = useState(initialEmail);

  if (state?.ok === true) {
    return (
      <div className="space-y-4">
        <div className="space-y-2 rounded-xl border border-neutral-200/80 bg-white p-4 text-sm text-neutral-700">
          <p className="font-medium text-neutral-900">Revisa tu correo</p>
          <p>
            Si existe una cuenta con <span className="font-medium">{email}</span>, te enviamos un
            link para cambiar tu contraseña.
          </p>
          <p className="text-neutral-500">Si no lo ves, busca en spam.</p>
        </div>
        <LinkButton href="/entrar" variant="secondary">
          Volver a entrar
        </LinkButton>
      </div>
    );
  }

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
      <ErrorText>{state?.error}</ErrorText>
      <div className="pt-1">
        <SubmitButton pendingLabel="Enviando...">Enviar link</SubmitButton>
      </div>
    </form>
  );
}
