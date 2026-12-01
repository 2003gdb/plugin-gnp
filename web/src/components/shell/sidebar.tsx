'use client';

// App menu: a sidebar on desktop, a top bar on phones. The agent's name on top; the assistant's status and «Salir» at the bottom.
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { JSX } from 'react';
import { signOut } from '@/app/actions/session';
import { Avatar } from '@/components/crm/avatar';
import type { AssistantStatus } from '@/lib/whatsapp/assistant-status';
import { AssistantStatusCard } from './assistant-status';
import { ChatIcon, GearIcon, LogoutIcon, PeopleIcon } from './nav-icons';

const ITEMS = [
  { href: '/clientes', label: 'Clientes', Icon: PeopleIcon },
  { href: '/probar', label: 'Revisar asistente', Icon: ChatIcon },
  { href: '/ajustes', label: 'Ajustes', Icon: GearIcon },
] as const;

function NavLinks({ compact }: { compact: boolean }): JSX.Element {
  const path = usePathname();
  return (
    <>
      {ITEMS.map(({ href, label, Icon }) => {
        const active = path === href || path.startsWith(`${href}/`);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? 'page' : undefined}
            className={`press flex shrink-0 items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[14px] transition-colors ${
              active
                ? 'bg-neutral-900/[0.06] font-medium text-neutral-900'
                : 'text-neutral-600 hover:bg-neutral-900/[0.04] hover:text-neutral-900'
            }`}
          >
            <Icon />
            {compact ? label.split(' ')[0] : label}
          </Link>
        );
      })}
    </>
  );
}

function LogoutButton(): JSX.Element {
  return (
    <form action={signOut}>
      <button
        type="submit"
        aria-label="Salir"
        title="Salir"
        className="press grid h-8 w-8 place-items-center rounded-lg text-neutral-500 hover:bg-neutral-900/[0.05] hover:text-neutral-900"
      >
        <LogoutIcon />
      </button>
    </form>
  );
}

export function Sidebar({
  name,
  email,
  status,
}: {
  name: string;
  email: string;
  /** null when the status could not be loaded: show nothing rather than a wrong state. */
  status: AssistantStatus | null;
}): JSX.Element {
  return (
    <>
      <aside className="hidden w-60 shrink-0 flex-col px-3 py-4 md:flex">
        <div className="flex items-center gap-2.5 px-2.5 pb-6">
          <Avatar name={name} fallback={email} />
          <span className="truncate text-[15px] font-semibold tracking-tight">
            {name !== '' ? name : email}
          </span>
        </div>
        <nav aria-label="Menú" className="flex flex-col gap-0.5">
          <NavLinks compact={false} />
        </nav>
        <div className="mt-auto flex items-center gap-1">
          <div className="min-w-0 flex-1">
            {status !== null ? <AssistantStatusCard status={status} /> : null}
          </div>
          <LogoutButton />
        </div>
      </aside>

      <header className="material sticky top-0 z-20 flex items-center gap-1 overflow-x-auto border-b border-neutral-200/70 bg-neutral-100/80 px-3 py-2 backdrop-blur-xl md:hidden">
        <NavLinks compact />
        <div className="ml-auto">
          <LogoutButton />
        </div>
      </header>
    </>
  );
}
