import Link from 'next/link';
import type { JSX } from 'react';
import { finishOnboarding } from '@/app/actions/whatsapp';
import { TestChat } from '@/components/test-chat';
import { ErrorText, LinkButton, Narrow } from '@/components/ui';
import { kapsoConfigProblem } from '@/lib/env';
import { guideValues } from '@/lib/onboarding/meta-guide';
import type { Agent } from '@/types';
import type { TrialConnection } from '@/lib/whatsapp/trial-link';
import { ConnectForm } from './connect-form';
import { MetaGuide } from './meta-guide';
import { StepIndicator } from './step-indicator';
import { SubmitButton } from './submit-button';

// The profile screen (profile-step.tsx), then these three.
const TOTAL_STEPS = 4;

/** Step 2. What Facebook will ask for, before the agent opens its window. Also at /whatsapp/guia. */
export function GuideStep({ agent }: { agent: Pick<Agent, 'name' | 'email'> }): JSX.Element {
  return (
    <Narrow fill={false}>
      <StepIndicator step={2} total={TOTAL_STEPS} />
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold">Qué poner en Facebook</h1>
        <p className="text-base text-neutral-600">
          Para conectar tu WhatsApp, Facebook te pide estos datos. Puedes volver a esta guía cuando
          quieras.
        </p>
      </div>
      <MetaGuide values={guideValues(agent)} />
      <LinkButton href="/bienvenida">Continuar</LinkButton>
    </Narrow>
  );
}

/** Step 3. */
export function ConnectStep(): JSX.Element {
  const problem = kapsoConfigProblem();
  return (
    <Narrow fill={false}>
      <StepIndicator step={3} total={TOTAL_STEPS} />
      <h1 className="text-2xl font-semibold">Conecta tu WhatsApp</h1>
      {problem !== null ? <ErrorText>{problem}</ErrorText> : <ConnectForm />}
      <Link
        href="/whatsapp/guia"
        target="_blank"
        className="inline-block text-sm text-neutral-600 underline hover:text-neutral-900"
      >
        ¿No sabes qué poner en Facebook? Ver la guía
      </Link>
    </Narrow>
  );
}

/** Step 4. */
export function TryStep({
  connection,
}: {
  readonly connection: TrialConnection | null;
}): JSX.Element {
  return (
    <Narrow fill={false}>
      <StepIndicator step={4} total={TOTAL_STEPS} />
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold">Revisa los expedientes</h1>
        <p className="text-neutral-600">
          Las respuestas y los datos del asistente se consultan en cada expediente.
        </p>
      </div>
      <TestChat onboarding connection={connection} />
      <form action={finishOnboarding}>
        <SubmitButton pendingLabel="Un momento...">Listo, ir a mis clientes</SubmitButton>
      </form>
    </Narrow>
  );
}
