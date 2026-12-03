'use client';

import type { JSX, ReactNode, SubmitEvent } from 'react';
import { Button, ErrorText, Narrow } from '@/components/ui';
import { StepIndicator } from './step-indicator';

export const TOTAL_STEPS = 3;

interface WizardScreenProps {
  step: number;
  title: string;
  intro: string | undefined;
  submit: string;
  isBusy: boolean;
  error: string | undefined;
  onSubmit: () => void;
  /** Goes one step back; undefined on the first screen. */
  onBack: (() => void) | undefined;
  /** Goes to a step already done, from the bar at the top. */
  onSelectStep: ((step: number) => void) | undefined;
  children: ReactNode;
}

/** One screen of the onboarding: back arrow, progress bar, title, the field and the button. */
export function WizardScreen(props: WizardScreenProps): JSX.Element {
  function onSubmit(event: SubmitEvent<HTMLFormElement>): void {
    event.preventDefault();
    props.onSubmit();
  }

  return (
    <Narrow fill={false}>
      {props.onBack === undefined ? null : (
        <button
          type="button"
          disabled={props.isBusy}
          onClick={props.onBack}
          className="-mb-3 -ml-1 flex items-center gap-1 self-start rounded-lg px-1 py-1 text-sm font-medium text-neutral-600 hover:text-neutral-900 disabled:opacity-50"
        >
          <span aria-hidden>←</span> Atrás
        </button>
      )}
      <StepIndicator step={props.step} total={TOTAL_STEPS} onSelect={props.onSelectStep} />
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold">{props.title}</h1>
        {props.intro === undefined ? null : (
          <p className="text-base text-neutral-600">{props.intro}</p>
        )}
      </div>
      <form onSubmit={onSubmit} noValidate className="space-y-5">
        {/* Above the field: on a long screen the agent sees it without scrolling. */}
        <ErrorText>{props.error}</ErrorText>
        {props.children}
        <Button type="submit" disabled={props.isBusy} aria-busy={props.isBusy}>
          {props.submit}
        </Button>
      </form>
    </Narrow>
  );
}
