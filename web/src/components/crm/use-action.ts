'use client';

import { useState, useTransition } from 'react';
import { redirectIfSignedOut } from '@/lib/signed-out';
import { logger } from '@/platform/logger';

type Result = { ok: true } | { ok: false; error: string };

interface ActionState {
  run: <R extends Result>(action: () => Promise<R>, onResult?: (result: R) => void) => void;
  pending: boolean;
  error: string | undefined;
  done: boolean;
}

/** Runs a server action in a transition and tracks pending, error and success for the form that called it. */
export function useAction(): ActionState {
  const [error, setError] = useState<string>();
  const [done, setDone] = useState(false);
  const [pending, startTransition] = useTransition();

  function run<R extends Result>(action: () => Promise<R>, onResult?: (result: R) => void): void {
    setError(undefined);
    setDone(false);
    startTransition(async () => {
      try {
        const result = await action();
        if (result.ok) setDone(true);
        else {
          setError(result.error);
          void redirectIfSignedOut();
        }
        onResult?.(result);
      } catch (err) {
        logger.error('server_action_failed', { error: err });
        void redirectIfSignedOut();
        setError('Algo salió mal. Revisa tu conexión e intenta de nuevo.');
      }
    });
  }

  return { run, pending, error, done };
}
