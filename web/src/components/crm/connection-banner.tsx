import type { JSX } from 'react';
import { connectWhatsapp } from '@/app/actions/whatsapp';
import { PendingButton } from '@/components/crm/settings-forms';
import { connectionReasonText } from '@/lib/whatsapp/connection-status';

/** Shown on every portal page while the agent's WhatsApp is down: customers get no answers until they reconnect. */
export function ConnectionBanner({ reason }: { reason: string | null }): JSX.Element {
  const why = connectionReasonText(reason);
  return (
    <div
      role="alert"
      className="space-y-3 border-b border-red-200 bg-red-50 px-5 py-4 text-red-800"
    >
      <p className="font-medium">Tu WhatsApp se desconectó. Tus clientes no reciben respuestas.</p>
      {why !== null ? <p className="text-sm">{why}</p> : null}
      <form action={connectWhatsapp} className="max-w-xs">
        <PendingButton pendingText="Abriendo...">Reconectar</PendingButton>
      </form>
    </div>
  );
}
