// Bottom left of the menu: is the assistant answering customers, and from which number. Opens Ajustes.
import Link from 'next/link';
import type { JSX } from 'react';
import type { AssistantStatus, AssistantTone } from '@/lib/whatsapp/assistant-status';

const DOT: Record<AssistantTone, string> = {
  green: 'bg-emerald-500',
  red: 'bg-red-500',
  gray: 'bg-neutral-400',
};

export function AssistantStatusCard({
  status,
  href = '/ajustes',
}: {
  status: AssistantStatus;
  href?: string;
}): JSX.Element {
  return (
    <Link
      href={href}
      className="press flex items-start gap-2.5 rounded-lg px-2.5 py-2 hover:bg-neutral-900/[0.04]"
    >
      <span aria-hidden className="grid h-5 w-4 shrink-0 place-items-center">
        <span className={`h-2 w-2 rounded-full ${DOT[status.tone]}`} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px] font-medium">{status.title}</span>
        {status.detail !== null ? (
          <span className="block truncate text-xs text-neutral-500">{status.detail}</span>
        ) : null}
      </span>
    </Link>
  );
}
