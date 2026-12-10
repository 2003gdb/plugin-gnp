import type { JSX } from 'react';
import { AuthCard } from '@/components/auth/auth-card';
import { AttentionInfo } from '@/components/crm/attention-v2/attention-info';
import { LinkButton } from '@/components/ui';

// Shown after sign up when Supabase asks the agent to confirm their email.
export default function ConfirmaCorreoPage(): JSX.Element {
  return (
    <AuthCard
      title="Revisa tu correo"
      subtitle="Te enviamos un link. Ábrelo para entrar."
      headerRight={<AttentionInfo label="Ayuda" text="Si no lo ves, busca en spam." />}
    >
      <div className="space-y-2">
        <LinkButton href="/entrar">Ya lo confirmé</LinkButton>
        <LinkButton href="/registro" variant="ghost">
          Regresar
        </LinkButton>
      </div>
    </AuthCard>
  );
}
