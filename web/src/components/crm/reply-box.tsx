'use client';

// Agent reply. Sending pauses the assistant for this client.
import { useRef } from 'react';
import type { JSX, SubmitEvent } from 'react';
import { sendAgentMessage } from '@/app/actions/crm';
import { Button, ErrorText } from '@/components/ui';
import { useAction } from './use-action';

export function ReplyBox({ contactId }: { contactId: string }): JSX.Element {
  const { run, pending, error } = useAction();
  const formRef = useRef<HTMLFormElement>(null);

  function onSubmit(event: SubmitEvent<HTMLFormElement>): void {
    event.preventDefault();
    const value = new FormData(event.currentTarget).get('text');
    const text = typeof value === 'string' ? value : '';
    if (text.trim() === '') return;
    run(
      () => sendAgentMessage(contactId, text),
      (result) => {
        // Clear the box once the message is saved, even if WhatsApp did not take it.
        if (result.ok || 'stored' in result) formRef.current?.reset();
      },
    );
  }

  return (
    <form ref={formRef} onSubmit={onSubmit} className="space-y-2">
      <label className="block">
        <span className="sr-only">Mensaje</span>
        <textarea
          name="text"
          rows={3}
          required
          maxLength={4096}
          placeholder="Escribe tu respuesta"
          className="w-full resize-y rounded-xl border border-neutral-300 px-4 py-3 text-base outline-none focus:border-neutral-900"
        />
      </label>
      <ErrorText>{error}</ErrorText>
      <Button type="submit" disabled={pending}>
        {pending ? 'Enviando...' : 'Enviar'}
      </Button>
    </form>
  );
}
