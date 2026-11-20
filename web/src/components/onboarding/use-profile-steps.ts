'use client';

// Where the agent is in the profile screens, and what they have typed. The step lives in the URL
// (`?paso=2`) so the browser's back button works; the answers live in the browser (a draft), so a
// reload or a closed tab does not lose them.
import { useSearchParams } from 'next/navigation';
import { useMemo, useState, useSyncExternalStore } from 'react';
import { parseDraft, readDraft, saveDraft } from '@/lib/onboarding/profile-draft';
import type { ProfileDraft, ProfileValues } from '@/lib/onboarding/profile-draft';

/** Welcome, description, public email, city. */
export const LAST_STEP = 4;

export interface ProfileSteps {
  /** False until the draft is read: showing a screen before that would flash the wrong one. */
  ready: boolean;
  step: number;
  values: ProfileValues;
  setValues: (values: ProfileValues) => void;
  /**
   * Moves to a step; the agent can always return to one already reached. `values` are the answers to
   * keep, for when they were just given and `values` above has not caught up yet.
   */
  goTo: (step: number, values?: ProfileValues) => void;
}

// The draft only changes through this hook, so there is nothing to listen to.
const subscribe = (): (() => void) => () => undefined;

export function useProfileSteps(email: string): ProfileSteps {
  const params = useSearchParams();
  // `null` on the server and while hydrating; the saved text (maybe empty) once in the browser.
  const raw = useSyncExternalStore(
    subscribe,
    () => readDraft(email),
    () => null,
  );
  const stored = useMemo(() => (raw === null ? undefined : parseDraft(raw, LAST_STEP)), [raw]);
  const [edited, setEdited] = useState<ProfileDraft>();
  const current = edited ??
    stored ?? {
      values: { description: '', publicEmail: email, city: '' },
      furthest: 1,
    };

  function update(next: ProfileDraft): void {
    setEdited(next);
    saveDraft(email, next);
  }

  // A step in the URL that was never reached (or is not a number) falls back to the furthest one.
  const requested = Number(params.get('paso'));
  const step = Number.isInteger(requested) ? Math.min(Math.max(requested, 1), current.furthest) : 1;

  return {
    ready: raw !== null,
    step,
    values: current.values,
    setValues: (values) => {
      update({ values, furthest: current.furthest });
    },
    goTo: (target, values = current.values) => {
      update({ values, furthest: Math.max(current.furthest, target) });
      window.history.pushState(null, '', `?paso=${String(target)}`);
    },
  };
}
