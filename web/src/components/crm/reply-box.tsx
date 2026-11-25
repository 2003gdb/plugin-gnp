'use client';

// Agent reply composer: Enter sends, Shift+Enter adds a line. The assistant keeps answering.
import { useState } from 'react';
import type { JSX, SubmitEvent } from 'react';
import { sendAgentMessage } from '@/app/actions/crm';
import { useAction } from './use-action';

export function ReplyBox({
  contactId,
  onSent,
}: {
  contactId: string;
  /** The message was stored (sent or not): the thread should show it. */
  onSent?: () => void;
}): JSX.Element {
  const { run, pending, error } = useAction();
  const [text, setText] = useState('');

  function send(): void {
    const body = text;
    if (body.trim() === '' || pending) return;
    run(
      () => sendAgentMessage(contactId, body),
      (result) => {
        // Clear the box once the message is saved, even if WhatsApp did not take it.
        if (result.ok || 'stored' in result) {
          setText('');
          onSent?.();
        }
      },
    );
  }

  function onSubmit(event: SubmitEvent<HTMLFormElement>): void {
    event.preventDefault();
    send();
  }

  return (
    <form onSubmit={onSubmit} className="border-t border-neutral-200/80 p-3">
      {error !== undefined ? (
        <p role="alert" className="px-1 pb-2 text-xs text-red-600">
          {error}
        </p>
      ) : null}
      <div className="flex items-end gap-2 rounded-2xl border border-neutral-200 bg-white py-1 pr-1 pl-3.5 focus-within:border-neutral-300 focus-within:ring-4 focus-within:ring-neutral-900/5">
        <label className="min-w-0 flex-1">
          <span className="sr-only">Mensaje</span>
          <textarea
            value={text}
            rows={1}
            maxLength={4096}
            placeholder="Escribe un mensaje"
            onChange={(e) => {
              setText(e.target.value);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                send();
              }
            }}
            className="field-sizing-content block max-h-40 w-full resize-none bg-transparent py-1.5 text-[14px] outline-none placeholder:text-neutral-400"
          />
        </label>
        <button
          type="submit"
          aria-label="Enviar"
          disabled={pending || text.trim() === ''}
          className="press grid h-8 w-8 shrink-0 place-items-center rounded-full bg-sky-500 text-white transition-opacity disabled:opacity-30"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden>
            <path d="M12 19V5M5 12l7-7 7 7" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      </div>
    </form>
  );
}
