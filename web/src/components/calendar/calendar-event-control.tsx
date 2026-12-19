import Link from 'next/link';
import type { JSX, ReactNode } from 'react';
import type { CalendarEvent } from '@/lib/crm/agent-calendar';

export interface CalendarEventHandlers {
  open: (event: CalendarEvent) => void;
  prefetch: (id: string) => void;
}

export function CalendarEventControl({
  event,
  handlers,
  className,
  tabIndex,
  children,
}: {
  event: CalendarEvent;
  handlers: CalendarEventHandlers;
  className: string;
  tabIndex?: number | undefined;
  children: ReactNode;
}): JSX.Element {
  const { action } = event;
  if (action === null) return <div className={className}>{children}</div>;
  const interactive = `${className} pointer-events-auto focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-blue-600`;
  if ('href' in action) {
    return (
      <Link prefetch={false} href={action.href} tabIndex={tabIndex} className={interactive}>
        {children}
      </Link>
    );
  }
  const prefetch = (): void => {
    handlers.prefetch(action.contactId);
  };
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      tabIndex={tabIndex}
      className={`${interactive} w-full text-left`}
      onPointerEnter={prefetch}
      onFocus={prefetch}
      onClick={() => {
        handlers.open(event);
      }}
    >
      {children}
    </button>
  );
}
