'use client';

// Settings form: agent name (autosaves).
import { useState } from 'react';
import type { JSX } from 'react';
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
