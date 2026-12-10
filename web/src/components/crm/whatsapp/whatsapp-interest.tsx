'use client';

// Agent without WhatsApp connected: they can say they want the assistant while we build it (owner, 2026-12-10).
import { useEffect, useState, type JSX } from 'react';
import { markWhatsappInterest, readWhatsappInterest } from '@/app/actions/whatsapp-tab';
import { Button, ErrorText, Spinner } from '@/components/ui';

type State =
  | { kind: 'loading' }
  | { kind: 'idle'; error?: string }
  | { kind: 'saving' }
  | { kind: 'interested' };

export function WhatsAppInterest({ readOnly }: { readOnly: boolean }): JSX.Element {
  const [state, setState] = useState<State>({ kind: 'loading' });

  useEffect(() => {
    let current = true;
    readWhatsappInterest()
      .then((result) => {
        if (!current) return;
        setState(
          result.ok && result.data !== null && result.data !== undefined
            ? { kind: 'interested' }
            : { kind: 'idle' },
        );
      })
      .catch(() => {
        if (current) setState({ kind: 'idle' });
      });
    return () => {
      current = false;
    };
  }, []);

  async function mark(): Promise<void> {
    setState({ kind: 'saving' });
    try {
      const result = await markWhatsappInterest();
      setState(result.ok ? { kind: 'interested' } : { kind: 'idle', error: result.error });
    } catch {
      setState({ kind: 'idle', error: 'No se pudo guardar. Intenta de nuevo.' });
    }
  }

  if (state.kind === 'loading') return <Spinner />;
  return (
    <div className="space-y-3 rounded-xl border border-neutral-200 p-5 text-center">
      <p className="font-medium">Asistente de WhatsApp</p>
      <p className="text-sm text-neutral-600">Responde a tus clientes y cotiza por ti.</p>
      {state.kind === 'interested' ? (
        <p role="status" className="text-sm font-medium text-emerald-700">
          ✓ Listo. Te contactamos cuando esté listo.
        </p>
      ) : readOnly ? null : (
        <>
          <Button
            className="w-auto"
            disabled={state.kind === 'saving'}
            onClick={() => {
              void mark();
            }}
          >
            {state.kind === 'saving' ? 'Guardando…' : 'Me interesa'}
          </Button>
          <ErrorText>{state.kind === 'idle' ? state.error : undefined}</ErrorText>
        </>
      )}
    </div>
  );
}
