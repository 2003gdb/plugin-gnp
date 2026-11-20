'use client';

// Settings controls: assistant on/off, agent name, and the WhatsApp reconnect button.
import { useState } from 'react';
import type { JSX, SubmitEvent } from 'react';
import { useFormStatus } from 'react-dom';
import { setBotEnabled, updateAgentName } from '@/app/actions/crm';
import { Button, ErrorText, Field } from '@/components/ui';
import { useAction } from './use-action';

export function BotEnabledToggle({ enabled }: { enabled: boolean }): JSX.Element {
  const { run, pending, error } = useAction();
  return (
    <div className="space-y-3">
      <p className="text-base font-medium">
        {enabled ? 'Asistente encendido' : 'Asistente apagado'}
      </p>
      <p className="text-sm text-neutral-600">
        {enabled
          ? 'Responde a tus clientes por WhatsApp.'
          : 'Nadie responde por ti. Tú contestas a cada cliente.'}
      </p>
      <Button
        variant="secondary"
        disabled={pending}
        onClick={() => {
          run(() => setBotEnabled(!enabled));
        }}
      >
        {pending ? 'Guardando...' : enabled ? 'Apagar asistente' : 'Encender asistente'}
      </Button>
      <ErrorText>{error}</ErrorText>
    </div>
  );
}

export function AgentNameForm({ name }: { name: string }): JSX.Element {
  const { run, pending, error, done } = useAction();
  const [preview, setPreview] = useState(name);

  function onSubmit(event: SubmitEvent<HTMLFormElement>): void {
    event.preventDefault();
    const field = new FormData(event.currentTarget).get('name');
    const value = typeof field === 'string' ? field : '';
    run(() => updateAgentName(value));
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <Field
        label="Tu nombre"
        name="name"
        defaultValue={name}
        required
        maxLength={80}
        autoComplete="name"
        onChange={(e) => {
          setPreview(e.target.value);
        }}
      />
      <p className="text-sm text-neutral-600">
        El asistente dice: &quot;Soy el asistente de{' '}
        {preview.trim() !== '' ? preview.trim() : '...'}&quot;
      </p>
      <ErrorText>{error}</ErrorText>
      {done && !pending ? <p className="text-sm text-green-700">Guardado</p> : null}
      <Button type="submit" disabled={pending}>
        {pending ? 'Guardando...' : 'Guardar nombre'}
      </Button>
    </form>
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
    <Button type="submit" variant="secondary" disabled={pending}>
      {pending ? pendingText : children}
    </Button>
  );
}
