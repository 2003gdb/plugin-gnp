import type { JSX } from 'react';
import { connectWhatsapp } from '@/app/actions/whatsapp';
import { connectionReasonText } from '@/lib/whatsapp/connection-status';

/** Shown on every portal page while the agent's WhatsApp is down: customers get no answers until they reconnect. */
export function ConnectionBanner({ reason }: { reason: string | null }): JSX.Element {
  const why = connectionReasonText(reason);
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-red-100 bg-red-50/70 px-5 py-2.5 text-[13px] text-red-800"
    >
      <span className="h-1.5 w-1.5 rounded-full bg-red-500" aria-hidden />
      <p className="font-medium">Tu WhatsApp se desconectó. Tus clientes no reciben respuestas.</p>
      {why !== null ? <p className="text-red-700/80">{why}</p> : null}
      <form action={connectWhatsapp} className="ml-auto">
        <button
          type="submit"
          className="press rounded-md bg-red-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-red-700"
        >
          Reconectar
        </button>
      </form>
    </div>
  );
}
