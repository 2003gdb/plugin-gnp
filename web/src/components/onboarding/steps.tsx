import Link from 'next/link';
import type { JSX } from 'react';
import { finishOnboarding } from '@/app/actions/whatsapp';
import { TestChat } from '@/components/test-chat';
import { ErrorText, LinkButton, Narrow } from '@/components/ui';
import { appUrl, kapsoConfigProblem } from '@/lib/env';
import { guideValues } from '@/lib/onboarding/meta-guide';
import type { Agent } from '@/types';
import { ConnectForm } from './connect-form';
import { MetaGuide } from './meta-guide';
import { StepIndicator } from './step-indicator';
import { SubmitButton } from './submit-button';

// Welcome, three profile screens (the profile wizard), then these four.
const TOTAL_STEPS = 7;

/** Step 4. Shown once, right after the profile is saved. */
export function ProfileDone({ name }: { name: string }): JSX.Element {
  const firstName = name.trim().split(/\s+/)[0] ?? '';
  return (
    <Narrow fill={false}>
      <StepIndicator step={4} total={TOTAL_STEPS} />
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold">
          {firstName === '' ? '¡Felicidades!' : `¡Felicidades, ${firstName}!`}
        </h1>
        <p className="text-base text-neutral-600">
          Estamos construyendo tu página web. Mientras queda lista, sigue con los siguientes pasos.
        </p>
      </div>
      <LinkButton href="/bienvenida?paso=guia">Continuar</LinkButton>
    </Narrow>
  );
}

/** Step 5. What Facebook will ask for, before the agent opens its window. Also at /whatsapp/guia. */
export function GuideStep({
  agent,
}: {
  agent: Pick<Agent, 'name' | 'email' | 'public_email' | 'slug'>;
}): JSX.Element {
  return (
    <Narrow fill={false}>
      <StepIndicator step={5} total={TOTAL_STEPS} />
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold">Qué poner en Facebook</h1>
        <p className="text-base text-neutral-600">
          Para conectar tu WhatsApp, Facebook te pide estos datos. Puedes volver a esta guía cuando
          quieras.
        </p>
      </div>
      <MetaGuide values={guideValues(agent, appUrl())} />
      <LinkButton href="/bienvenida">Continuar</LinkButton>
    </Narrow>
  );
}

/** Step 6. */
export function ConnectStep({ pageUrl }: { pageUrl: string }): JSX.Element {
  const problem = kapsoConfigProblem();
  return (
    <Narrow fill={false}>
      <StepIndicator step={6} total={TOTAL_STEPS} />
      <h1 className="text-2xl font-semibold">Conecta tu WhatsApp</h1>
      {problem !== null ? <ErrorText>{problem}</ErrorText> : <ConnectForm pageUrl={pageUrl} />}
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

/** Step 7. */
export function TryStep(): JSX.Element {
  return (
    <Narrow fill={false}>
      <StepIndicator step={7} total={TOTAL_STEPS} />
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold">Pruébalo</h1>
        <p className="text-neutral-600">Escribe como si fueras tu cliente.</p>
      </div>
      <TestChat />
      <form action={finishOnboarding}>
        <SubmitButton pendingLabel="Un momento...">Listo, ir a mis clientes</SubmitButton>
      </form>
    </Narrow>
  );
}
