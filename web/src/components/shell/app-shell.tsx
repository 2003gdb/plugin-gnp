import type { JSX, ReactNode } from 'react';
import { ConnectionBanner } from '@/components/crm/connection-banner';
import type { AssistantStatus } from '@/lib/whatsapp/assistant-status';
import type { WhatsappConnection } from '@/types';
import { Sidebar } from './sidebar';

type Connection = Pick<WhatsappConnection, 'provider' | 'status' | 'status_reason'> | null;

// The portal's frame: menu on the left, the page in a white panel. The agent's own pages and an admin's
// "ver como" of that agent (viewAs) use the same frame, so the admin sees exactly what the agent sees.
export function AppShell(props: {
  name: string;
  email: string;
  status: AssistantStatus | null;
  connection: Connection;
  viewAs?: string | undefined;
  children: ReactNode;
}): JSX.Element {
  const { connection } = props;
  const disconnected = connection?.provider === 'kapso' && connection.status === 'disconnected';
  return (
    <div className="flex min-h-dvh flex-col md:h-dvh md:flex-row">
      <Sidebar name={props.name} email={props.email} status={props.status} viewAs={props.viewAs} />
      <div className="flex min-w-0 flex-1 flex-col md:py-2 md:pr-2">
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-white md:rounded-xl md:border md:border-neutral-200/80 md:shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
          {disconnected ? (
            <ConnectionBanner
              reason={connection.status_reason}
              readOnly={props.viewAs !== undefined}
            />
          ) : null}
          <main className="relative min-h-0 flex-1 overflow-y-auto">{props.children}</main>
        </div>
      </div>
    </div>
  );
}
