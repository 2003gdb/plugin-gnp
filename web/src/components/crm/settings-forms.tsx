'use client';

// Settings rows: assistant on/off (a switch, saves at once), agent name (autosaves), and the
// WhatsApp reconnect button.
import { useState } from 'react';
import type { JSX } from 'react';
import { useFormStatus } from 'react-dom';
import { setBotEnabled, updateAgentName } from '@/app/actions/crm';
import { Switch } from '@/components/ui';
import { logger } from '@/platform/logger';
import { SaveIndicator, SaveStatusProvider } from './save-status';
import { useAutosave } from './use-autosave';

// The switch keeps its own state: the page re-rendered by the action reads the agent cached before the
// save, so its `enabled` prop can be stale. It flips at once and only goes back if the save fails.
export function BotEnabledToggle({ enabled }: { enabled: boolean }): JSX.Element {
  const [shown, setShown] = useState(enabled);
  const [error, setError] = useState<string>();

  async function toggle(): Promise<void> {
    const next = !shown;
    setError(undefined);
    setShown(next);
    try {
      const result = await setBotEnabled(next);
      if (result.ok) return;
      setError(result.error);
    } catch (err) {
      logger.error('set_bot_enabled_failed', { error: err });
      setError('Revisa tu conexión e intenta de nuevo.');
    }
    setShown(!next);
  }

  return (
    <div className="flex items-center gap-3 px-4 py-3">
      <div className="min-w-0 flex-1">
        <p className="font-medium">Responder por mí</p>
        <p className={`text-[13px] ${error !== undefined ? 'text-red-600' : 'text-neutral-500'}`}>
          {error ??
            (shown
              ? 'El asistente contesta a tus clientes por WhatsApp.'
              : 'Apagado: tú contestas a cada cliente.')}
        </p>
      </div>
      <Switch
        checked={shown}
        label="Responder por mí"
        onChange={() => {
          void toggle();
        }}
      />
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
