'use client';

// The first screens of the onboarding: the agent tells us about themselves and gets their own web
// page. One question per screen; nothing goes to the server until the last one, and the agent can
// go back and change any answer before that.
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { JSX } from 'react';
import { saveAgentProfile } from '@/app/actions/profile';
import { useAction } from '@/components/crm/use-action';
import { Field } from '@/components/ui';
import { profileFieldError } from '@/lib/onboarding/profile';
import type { ProfileField } from '@/lib/onboarding/profile';
import { clearDraft } from '@/lib/onboarding/profile-draft';
import type { ProfileValues } from '@/lib/onboarding/profile-draft';
import { CityPicker } from './city-picker';
import { DescriptionStep } from './description-step';
import { LAST_STEP, useProfileSteps } from './use-profile-steps';
import type { ProfileSteps } from './use-profile-steps';
import { WizardScreen } from './wizard-screen';

const DONE_URL = '/bienvenida?pagina=lista';

// Screens after the welcome: the first one is step 2.
const SCREENS = [
  {
    field: 'description',
    title: 'Describe como quieres que tus clientes te conozcan.',
    intro: undefined,
    submit: 'Continuar',
  },
  {
    field: 'publicEmail',
    title: 'Tu correo para clientes',
    intro: 'Aparece en tu página para que te escriban. Cualquiera podrá verlo.',
    submit: 'Continuar',
  },
  {
    field: 'city',
    title: '¿En qué ciudad trabajas?',
    intro: 'Así tus clientes saben que estás cerca.',
    submit: 'Crear mi página',
  },
] as const satisfies readonly {
  field: ProfileField;
  title: string;
  intro: string | undefined;
  submit: string;
}[];

export function ProfileWizard({ email }: { email: string }): JSX.Element | null {
  const steps = useProfileSteps(email);
  if (!steps.ready) return null;
  if (steps.step === 1) {
    return (
      <WizardScreen
        step={1}
        title="Vamos a crearte una página web!!"
        intro={undefined}
        submit="Siguiente"
        isBusy={false}
        error={undefined}
        onSubmit={() => {
          steps.goTo(2);
        }}
        onBack={undefined}
        onSelectStep={undefined}
      >
        {null}
      </WizardScreen>
    );
  }
  return (
    <ProfileScreen email={email} steps={steps} screen={SCREENS[steps.step - 2] ?? SCREENS[0]} />
  );
}

interface ProfileScreenProps {
  email: string;
  steps: ProfileSteps;
  screen: (typeof SCREENS)[number];
}

function ProfileScreen({ email, steps, screen }: ProfileScreenProps): JSX.Element {
  const router = useRouter();
  const { run, pending, error } = useAction();
  const [problem, setProblem] = useState<string>();
  const { step, values } = steps;

  function goTo(target: number, kept?: ProfileValues): void {
    setProblem(undefined);
    steps.goTo(target, kept);
  }

  function setValue(value: string): void {
    setProblem(undefined);
    steps.setValues({ ...values, [screen.field]: value });
  }

  /** Checks the current answer; on the last screen, saves everything. */
  function advance(value: string): void {
    const found = profileFieldError(screen.field, value);
    setProblem(found);
    if (found !== undefined) return;
    const next = { ...values, [screen.field]: value };
    if (step < LAST_STEP) {
      goTo(step + 1, next);
      return;
    }
    steps.setValues(next);
    run(
      () => saveAgentProfile(next),
      (result) => {
        if (!result.ok) return;
        clearDraft(email);
        router.replace(DONE_URL);
      },
    );
  }

  return (
    <WizardScreen
      step={step}
      title={screen.title}
      intro={screen.intro}
      submit={pending ? 'Creando tu página...' : screen.submit}
      isBusy={pending}
      error={problem ?? error}
      onSubmit={() => {
        advance(values[screen.field]);
      }}
      onBack={() => {
        goTo(step - 1);
      }}
      onSelectStep={goTo}
    >
      <ScreenField
        field={screen.field}
        value={values[screen.field]}
        isBusy={pending}
        onChange={setValue}
        onPick={advance}
      />
    </WizardScreen>
  );
}

interface ScreenFieldProps {
  field: ProfileField;
  value: string;
  isBusy: boolean;
  onChange: (value: string) => void;
  /** An answer that also moves on: a city chosen with one tap. */
  onPick: (value: string) => void;
}

function ScreenField({ field, value, isBusy, onChange, onPick }: ScreenFieldProps): JSX.Element {
  if (field === 'description') return <DescriptionStep value={value} onChange={onChange} />;
  if (field === 'city') {
    return <CityPicker value={value} disabled={isBusy} onChange={onChange} onPick={onPick} />;
  }
  return (
    <Field
      label="Correo"
      name="publicEmail"
      type="email"
      inputMode="email"
      autoComplete="email"
      value={value}
      onChange={(event) => {
        onChange(event.target.value);
      }}
    />
  );
}
