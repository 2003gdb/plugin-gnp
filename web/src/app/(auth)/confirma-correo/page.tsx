import type { JSX } from 'react';
import { LinkButton, Narrow } from '@/components/ui';

// Shown after sign up when Supabase asks the agent to confirm their email.
export default function ConfirmaCorreoPage(): JSX.Element {
  return (
    <Narrow>
      <div className="space-y-3">
        <h1 className="text-2xl font-semibold">Revisa tu correo</h1>
        <p className="text-neutral-600">Te enviamos un link. Ábrelo para entrar.</p>
        <p className="text-sm text-neutral-500">Si no lo ves, busca en spam.</p>
      </div>
      <LinkButton href="/entrar" variant="secondary">
        Ya lo confirmé
      </LinkButton>
    </Narrow>
  );
}
