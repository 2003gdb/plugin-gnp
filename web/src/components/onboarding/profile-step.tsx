'use client';

// Step 1: the agent's name and whether they are an agent or a broker. One screen, one tap each.
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { JSX } from 'react';
import { saveAgentProfile } from '@/app/actions/profile';
import { useAction } from '@/components/crm/use-action';
import { Field } from '@/components/ui';
import { AGENT_TYPES, profileSchema } from '@/lib/onboarding/profile';
import type { AgentType } from '@/lib/onboarding/profile';
import { WizardScreen } from './wizard-screen';

const NEXT_URL = '/bienvenida?paso=guia';

export function ProfileStep({ name: initialName }: { name: string }): JSX.Element {
  const router = useRouter();
  const { run, pending, error } = useAction();
  const [name, setName] = useState(initialName);
  const [agentType, setAgentType] = useState<AgentType>();
  const [problem, setProblem] = useState<string>();

  function submit(): void {
    const parsed = profileSchema.safeParse({ name, agentType });
    if (!parsed.success) {
      setProblem(parsed.error.issues[0]?.message);
      return;
    }
    setProblem(undefined);
    run(
      () => saveAgentProfile(parsed.data),
      (result) => {
        if (result.ok) router.replace(NEXT_URL);
      },
    );
  }

  return (
    <WizardScreen
      step={1}
      title="Cuéntanos de ti"
      intro={undefined}
      submit={pending ? 'Guardando...' : 'Continuar'}
      isBusy={pending}
      error={problem ?? error}
      onSubmit={submit}
      onBack={undefined}
      onSelectStep={undefined}
    >
      <Field
        label="Tu nombre"
        name="name"
        autoComplete="name"
        maxLength={80}
        value={name}
        onChange={(event) => {
          setProblem(undefined);
          setName(event.target.value);
        }}
      />
      <fieldset className="space-y-2">
        <legend className="mb-2 text-sm font-medium text-neutral-700">
          ¿Eres agente o corredor?
        </legend>
        <div className="grid grid-cols-2 gap-3">
          {AGENT_TYPES.map((type) => {
            const selected = agentType === type.value;
            return (
              <button
                key={type.value}
                type="button"
                aria-pressed={selected}
                disabled={pending}
                onClick={() => {
                  setProblem(undefined);
                  setAgentType(type.value);
                }}
                className={`rounded-xl border px-4 py-4 text-base font-medium disabled:opacity-50 ${
                  selected
                    ? 'border-neutral-900 bg-neutral-900 text-white'
                    : 'border-neutral-300 bg-white text-neutral-900 hover:border-neutral-500'
                }`}
              >
                {type.label}
              </button>
            );
          })}
        </div>
      </fieldset>
    </WizardScreen>
  );
}
