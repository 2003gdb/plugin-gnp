'use client';

// Single onboarding screen: the agent's name and whether they are an agent or a broker, then straight into the CRM.
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { JSX, SubmitEvent } from 'react';
import { saveAgentProfile } from '@/app/actions/profile';
import { useAction } from '@/components/crm/use-action';
import { Button, ErrorText, Field, Narrow } from '@/components/ui';
import { AGENT_TYPES, profileSchema } from '@/lib/onboarding/profile';
import type { AgentType } from '@/lib/onboarding/profile';

const NEXT_URL = '/clientes';

export function ProfileStep({ name: initialName }: { name: string }): JSX.Element {
  const router = useRouter();
  const { run, pending, error } = useAction();
  const [name, setName] = useState(initialName);
  const [agentType, setAgentType] = useState<AgentType>();
  const [problem, setProblem] = useState<string>();

  function onSubmit(event: SubmitEvent<HTMLFormElement>): void {
    event.preventDefault();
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
    <Narrow fill={false}>
      <h1 className="text-2xl font-semibold">Cuéntanos de ti</h1>
      <form onSubmit={onSubmit} noValidate className="space-y-5">
        <ErrorText>{problem ?? error}</ErrorText>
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
        <AgentTypePicker
          value={agentType}
          disabled={pending}
          onPick={(type) => {
            setProblem(undefined);
            setAgentType(type);
          }}
        />
        <Button type="submit" disabled={pending} aria-busy={pending}>
          {pending ? 'Guardando...' : 'Continuar'}
        </Button>
      </form>
    </Narrow>
  );
}

function AgentTypePicker(props: {
  value: AgentType | undefined;
  disabled: boolean;
  onPick: (type: AgentType) => void;
}): JSX.Element {
  return (
    <fieldset className="space-y-2">
      <legend className="mb-2 text-sm font-medium text-neutral-700">
        ¿Eres agente o corredor?
      </legend>
      <div className="grid grid-cols-2 gap-3">
        {AGENT_TYPES.map((type) => {
          const selected = props.value === type.value;
          return (
            <button
              key={type.value}
              type="button"
              aria-pressed={selected}
              disabled={props.disabled}
              onClick={() => {
                props.onPick(type.value);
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
  );
}
