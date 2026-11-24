'use client';

// App menu: a sidebar on desktop, a top bar on phones. The agent and «Salir» sit at the bottom.
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { JSX } from 'react';
import { signOut } from '@/app/actions/session';
import { Avatar } from '@/components/crm/avatar';
import { ChatIcon, GearIcon, LogoutIcon, PeopleIcon } from './nav-icons';

const ITEMS = [
  { href: '/clientes', label: 'Clientes', Icon: PeopleIcon },
  { href: '/probar', label: 'Probar asistente', Icon: ChatIcon },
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

export function Sidebar({ name, email }: { name: string; email: string }): JSX.Element {
  return (
    <>
      <aside className="hidden w-60 shrink-0 flex-col px-3 py-4 md:flex">
        <div className="flex items-center gap-2.5 px-2.5 pb-6">
          <span className="grid h-7 w-7 place-items-center rounded-lg bg-neutral-900 text-[13px] font-semibold text-white">
            A
          </span>
          <span className="text-[15px] font-semibold tracking-tight">Asistente</span>
        </div>
        <nav aria-label="Menú" className="flex flex-col gap-0.5">
          <NavLinks compact={false} />
        </nav>
        <div className="mt-auto flex items-center gap-2.5 rounded-lg px-2.5 py-2">
          <Avatar name={name} fallback={email} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-medium">{name !== '' ? name : 'Tu cuenta'}</p>
            <p className="truncate text-xs text-neutral-500">{email}</p>
          </div>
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
        </div>
      </aside>

      <header className="material sticky top-0 z-20 flex items-center gap-1 overflow-x-auto border-b border-neutral-200/70 bg-neutral-100/80 px-3 py-2 backdrop-blur-xl md:hidden">
        <NavLinks compact />
        <form action={signOut} className="ml-auto">
          <button
            type="submit"
            aria-label="Salir"
            className="press grid h-8 w-8 place-items-center rounded-lg text-neutral-500"
          >
            <LogoutIcon />
          </button>
        </form>
      </header>
    </>
  );
}
