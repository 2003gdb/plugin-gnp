import Link from 'next/link';
import type { JSX } from 'react';
import { connectWhatsapp } from '@/app/actions/whatsapp';
import { TestChat } from '@/components/test-chat';
import { ErrorText, LinkButton, Narrow } from '@/components/ui';
import { kapsoConfigProblem } from '@/lib/env';
import type { TrialConnection } from '@/lib/whatsapp/trial-link';
import { SubmitButton } from './submit-button';

export function ConnectStep(): JSX.Element {
  const problem = kapsoConfigProblem();
  return (
    <Narrow fill={false}>
      <h1 className="text-2xl font-semibold">Conecta tu WhatsApp</h1>
      {problem === null ? (
        <form action={connectWhatsapp}>
          <SubmitButton pendingLabel="Conectando...">Conectar WhatsApp</SubmitButton>
        </form>
      ) : (
        <ErrorText>{problem}</ErrorText>
      )}
      <Link href="/whatsapp/ayuda" className="text-sm text-neutral-600 underline">
        Ayuda para conectar tu número
      </Link>
      <LinkButton href="/clientes">Ir a mis clientes</LinkButton>
    </Narrow>
  );
}

export function TryStep({ connection }: { connection: TrialConnection }): JSX.Element {
  return (
    <Narrow fill={false}>
      <h1 className="text-2xl font-semibold">Revisa los expedientes</h1>
      <TestChat onboarding connection={connection} />
      <LinkButton href="/clientes">Ir a mis clientes</LinkButton>
    </Narrow>
  );
}
