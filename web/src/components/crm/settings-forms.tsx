'use client';

// Settings rows: assistant on/off (a switch, saves at once), agent name (autosaves), and the
// WhatsApp reconnect button.
import { useState } from 'react';
import type { JSX } from 'react';
import { useFormStatus } from 'react-dom';
import { updateAgentName } from '@/app/actions/crm';
import { SaveIndicator, SaveStatusProvider } from './save-status';
import { useAutosave } from './use-autosave';

/** `readOnly`: an admin's "ver como" shows the agent's name without saving changes. */
export function AgentNameForm({
  name,
  readOnly = false,
}: {
  name: string;
  readOnly?: boolean;
}): JSX.Element {
  return (
    <SaveStatusProvider>
      <AgentNameField name={name} readOnly={readOnly} />
    </SaveStatusProvider>
  );
}

function AgentNameField({
  name: initial,
  readOnly,
}: {
  name: string;
  readOnly: boolean;
}): JSX.Element {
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
        readOnly={readOnly}
        onChange={(e) => {
          setName(e.target.value);
          if (!readOnly && e.target.value.trim() !== '') autosave.schedule(e.target.value);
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
