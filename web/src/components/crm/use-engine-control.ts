'use client';

import { useRef, useState, useTransition } from 'react';
import type { ActionAccepted, PortalAction } from '@insurance-agent-platform/contracts';
import type { EngineControl } from '@/lib/engine-portal/controls';
import { controlLocked, receiveControl } from '@/lib/engine-portal/control-progress';
import type { ControlProgress } from '@/lib/engine-portal/control-progress';
import type { PortalResult } from '@/lib/engine-portal/result';

export interface ControlOperations {
  readonly submit: (input: unknown) => Promise<PortalResult<ActionAccepted>>;
  readonly inspect: (input: unknown) => Promise<PortalResult<ActionAccepted>>;
  readonly reload: () => Promise<void>;
}
export interface EngineControlState<Action extends PortalAction = EngineControl> {
  readonly progress: ControlProgress<Action>;
  readonly pending: boolean;
  readonly locked: boolean;
  readonly submit: (action: Action) => void;
  readonly retry: (inspect: boolean) => void;
}
export function useEngineControl<Action extends PortalAction = EngineControl>(
  operations: ControlOperations,
): EngineControlState<Action> {
  const [progress, setProgress] = useState<ControlProgress<Action>>({});
  const [pending, startTransition] = useTransition();
  const inFlight = useRef(false);
  function run(action: Action, inspect: boolean): void {
    if (inFlight.current) return;
    inFlight.current = true;
    startTransition(async () => {
      try {
        const result = await (inspect ? operations.inspect(action) : operations.submit(action));
        setProgress((current) => receiveControl(current, result));
        if (result.ok && result.value.status !== 'pending') await operations.reload();
      } catch {
        setProgress((current) => receiveControl(current, { ok: false, error: 'unavailable' }));
      } finally {
        inFlight.current = false;
      }
    });
  }
  function submit(action: Action): void {
    if (inFlight.current || controlLocked(progress)) return;
    setProgress({ action });
    run(action, false);
  }
  function retry(inspect: boolean): void {
    if (progress.action !== undefined) run(progress.action, inspect);
  }
  return { progress, pending, locked: controlLocked(progress), submit, retry };
}
