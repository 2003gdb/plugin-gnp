'use client';

// Copies a policy number from the clients table without opening the client. It sits above the row link.
import { useEffect, useState, type JSX } from 'react';
import { CheckIcon, CopyIcon } from './icons';

type CopyState = 'idle' | 'copied' | 'error';

const LABEL: Record<CopyState, string> = {
  idle: 'Copiar póliza',
  copied: 'Copiada',
  error: 'No se pudo copiar',
};

export function CopyPolicyButton({ number }: { number: string }): JSX.Element {
  const [state, setState] = useState<CopyState>('idle');

  useEffect(() => {
    if (state === 'idle') return;
    const timer = setTimeout(() => {
      setState('idle');
    }, 1500);
    return () => {
      clearTimeout(timer);
    };
  }, [state]);

  async function copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(number);
      setState('copied');
    } catch {
      // Clipboard blocked (no permission or insecure page): the red icon and tooltip tell the agent.
      setState('error');
    }
  }

  return (
    <button
      type="button"
      aria-label={`${LABEL.idle} ${number}`}
      title={LABEL[state]}
      onClick={() => {
        void copy();
      }}
      className={`press relative z-10 ml-1 inline-flex h-6 w-6 items-center justify-center rounded-md align-middle hover:bg-neutral-100 ${
        state === 'copied'
          ? 'text-emerald-600'
          : state === 'error'
            ? 'text-red-600'
            : 'text-neutral-400 hover:text-neutral-800'
      }`}
    >
      {state === 'copied' ? <CheckIcon /> : <CopyIcon />}
    </button>
  );
}
