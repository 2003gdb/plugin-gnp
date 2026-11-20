'use client';

// Stage picker and bot pause switch shown at the top of a client's page.
import { useOptimistic } from 'react';
import type { JSX } from 'react';
import { toggleBotPaused, updateStage } from '@/app/actions/crm';
import { Button, ErrorText } from '@/components/ui';
import { STAGES, type Stage } from '@/types';
import { useAction } from './use-action';

export function StageSelect({
  contactId,
  stage,
}: {
  contactId: string;
  stage: Stage;
}): JSX.Element {
  const { run, pending, error } = useAction();
  const [shown, setShown] = useOptimistic(stage);
  function change(next: Stage): void {
    run(async () => {
      setShown(next);
      return updateStage(contactId, next);
    });
  }
  return (
    <div className="space-y-2">
      <label className="block space-y-1">
        <span className="text-sm text-neutral-600">Etapa</span>
        <select
          value={shown}
          disabled={pending}
          onChange={(e) => {
            const next = STAGES.find((s) => s.value === e.target.value)?.value;
            if (next !== undefined) change(next);
          }}
          className="w-full rounded-xl border border-neutral-300 bg-white px-4 py-3 text-base outline-none focus:border-neutral-900 disabled:opacity-50"
        >
          {STAGES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
      </label>
      {pending ? <p className="text-sm text-neutral-500">Guardando...</p> : null}
      <ErrorText>{error}</ErrorText>
    </div>
  );
}

export function BotPauseToggle({
  contactId,
  paused,
}: {
  contactId: string;
  paused: boolean;
}): JSX.Element {
  const { run, pending, error } = useAction();
  return (
    <div className="space-y-2">
      <p className="text-sm text-neutral-600">
        {paused ? 'El asistente está en pausa. Tú respondes.' : 'El asistente está respondiendo.'}
      </p>
      <Button
        variant="secondary"
        disabled={pending}
        onClick={() => {
          run(() => toggleBotPaused(contactId, !paused));
        }}
      >
        {pending ? 'Guardando...' : paused ? 'Reanudar asistente' : 'Pausar asistente'}
      </Button>
      <ErrorText>{error}</ErrorText>
    </div>
  );
}
