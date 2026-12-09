import type { JSX } from 'react';

/** Minimal, neutral indicator shown in the CRM while the agent's WhatsApp is not yet connected. */
export function ConnectionBanner(): JSX.Element {
  return (
    <div
      role="status"
      className="flex items-center gap-2.5 border-b border-neutral-200/80 bg-neutral-50 px-5 py-2 text-[13px] text-neutral-600"
    >
      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-neutral-400" aria-hidden />
      <p className="font-medium">WhatsApp sin conectar</p>
    </div>
  );
}
