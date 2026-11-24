'use client';

// Settings rows: assistant on/off (a switch, saves at once), agent name (autosaves), and the
// WhatsApp reconnect button.
import { useOptimistic, useState, useTransition } from 'react';
import type { JSX } from 'react';
import { useFormStatus } from 'react-dom';
import { setBotEnabled, updateAgentName } from '@/app/actions/crm';
import { logger } from '@/platform/logger';
import { SaveIndicator, SaveStatusProvider } from './save-status';
import { useAutosave } from './use-autosave';

export function BotEnabledToggle({ enabled }: { enabled: boolean }): JSX.Element {
  const [shown, setShown] = useOptimistic(enabled);
  const [, startTransition] = useTransition();
  const [error, setError] = useState<string>();

  function toggle(): void {
    const next = !shown;
    setError(undefined);
    startTransition(async () => {
      setShown(next);
      try {
        const result = await setBotEnabled(next);
        if (!result.ok) setError(result.error);
      } catch (err) {
        logger.error('set_bot_enabled_failed', { error: err });
        setError('Revisa tu conexión e intenta de nuevo.');
      }
    });
  }

  return (
    <div className="flex items-center gap-3 px-4 py-3">
      <div className="min-w-0 flex-1">
        <p className="font-medium">Responder por mí</p>
        <p className="text-[13px] text-neutral-500">
          {error ??
            (shown
              ? 'El asistente contesta a tus clientes por WhatsApp.'
              : 'Apagado: tú contestas a cada cliente.')}
        </p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={shown}
        aria-label="Responder por mí"
        onClick={toggle}
        className={`relative h-[26px] w-[44px] shrink-0 rounded-full transition-colors duration-200 ${
          shown ? 'bg-emerald-500' : 'bg-neutral-200'
        }`}
      >
        <span
          className={`absolute top-[3px] left-[3px] h-5 w-5 rounded-full bg-white shadow-sm transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] ${
            shown ? 'translate-x-[18px]' : ''
          }`}
        />
      </button>
    </div>
  );
}

export function AgentNameForm({ name }: { name: string }): JSX.Element {
  return (
    <SaveStatusProvider>
      <AgentNameField name={name} />
    </SaveStatusProvider>
  );
}

function AgentNameField({ name: initial }: { name: string }): JSX.Element {
  const [name, setName] = useState(initial);
  const autosave = useAutosave(updateAgentName);
  return (
    <div className="space-y-1.5 px-4 py-3">
      <div className="flex items-center justify-between">
        <label htmlFor="agent-name" className="font-medium">
          Tu nombre
        </label>
        <SaveIndicator />
      </div>
      <input
        id="agent-name"
        value={name}
        maxLength={80}
        autoComplete="name"
        onChange={(e) => {
          setName(e.target.value);
          if (e.target.value.trim() !== '') autosave.schedule(e.target.value);
        }}
        onBlur={autosave.flush}
        className="h-9 w-full rounded-lg border border-neutral-200 px-3 text-[14px] outline-none focus:border-neutral-400 focus:ring-4 focus:ring-neutral-900/5"
      />
      <p className="text-[13px] text-neutral-500">
        Tu asistente se presenta: «Soy el asistente de {name.trim() !== '' ? name.trim() : '…'}».
      </p>
    </div>
  );
}

/** Submit button that disables itself while its parent form's server action runs. */
export function PendingButton({
  children,
  pendingText,
}: {
  children: string;
  pendingText: string;
}): JSX.Element {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="press rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-[13px] font-medium shadow-xs hover:bg-neutral-50 disabled:opacity-50"
    >
      {pending ? pendingText : children}
    </button>
  );
}
