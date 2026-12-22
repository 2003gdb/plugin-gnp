'use client';

// App menu: a sidebar on desktop, a top bar on phones. The agent's name on top; the assistant's status and «Salir» at the bottom.
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import posthog from 'posthog-js';
import type { JSX } from 'react';
import { signOut } from '@/app/actions/session';
import { Avatar } from '@/components/crm/avatar';
import { CalendarIcon } from '@/components/crm/icons';
import { clearAllIntakeDrafts } from '@/components/crm/new-client/intake-draft-store';
import { listPaths } from '@/lib/crm/list-query';
import type { AssistantStatus } from '@/lib/whatsapp/assistant-status';
import { AssistantStatusCard } from './assistant-status';
import { FinanceIcon, GearIcon, LogoutIcon, PeopleIcon } from './nav-icons';

/** `base`: '' for the agent, /admin/ver/<agent> in an admin's "ver como" (lib/crm/list-query.ts). */
function items(base: string) {
  return [
    // In "ver como" the case pages live next to the list (/casos) instead of under it.
    { href: `${base}/clientes`, also: `${base}/casos/`, label: 'Clientes', Icon: PeopleIcon },
    { href: `${base}/calendario`, also: null, label: 'Calendario', Icon: CalendarIcon },
    { href: `${base}/finanzas`, also: null, label: 'Finanzas', Icon: FinanceIcon },
    { href: `${base}/ajustes`, also: null, label: 'Ajustes', Icon: GearIcon },
  ];
}

function NavLinks({ compact, base }: { compact: boolean; base: string }): JSX.Element {
  const path = usePathname();
  return (
    <>
      {items(base).map(({ href, also, label, Icon }) => {
        const active =
          path === href || path.startsWith(`${href}/`) || (also !== null && path.startsWith(also));
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? 'page' : undefined}
            className={`press flex shrink-0 items-center rounded-lg py-1.5 transition-colors ${
              compact
                ? 'gap-1 px-1 text-[13px] max-sm:[&_svg]:size-3.5 sm:gap-2.5 sm:px-2.5 sm:text-sm'
                : 'gap-2.5 px-2.5 text-sm'
            } ${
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
    <form
      action={signOut}
      onSubmit={() => {
        if (posthog.__loaded) posthog.reset();
        void clearAllIntakeDrafts();
      }}
    >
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

/** In an admin's "ver como": the way back to the admin page, the only thing the agent does not see. */
function BackToAdmin({ compact }: { compact: boolean }): JSX.Element {
  return (
    <Link
      href="/admin"
      className={`press flex shrink-0 items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 font-medium text-amber-900 hover:bg-amber-100 ${
        compact ? 'px-2.5 py-1.5 text-[13px]' : 'mb-4 px-2.5 py-2 text-[13px]'
      }`}
    >
      <span aria-hidden>←</span>
      {compact ? 'Admin' : 'Regresar a admin'}
    </Link>
  );
}

export function Sidebar({
  name,
  email,
  status,
  viewAs,
}: {
  name: string;
  email: string;
  /** null when the status could not be loaded: show nothing rather than a wrong state. */
  status: AssistantStatus | null;
  /** The agent an admin is looking at ("ver como"): links stay inside that view. */
  viewAs?: string | undefined;
}): JSX.Element {
  const { base } = listPaths(viewAs);
  return (
    <>
      <aside className="hidden w-60 shrink-0 flex-col px-3 py-4 md:flex">
        {viewAs === undefined ? null : <BackToAdmin compact={false} />}
        <div className="flex items-center gap-2.5 px-2.5 pb-6">
          <Avatar name={name} fallback={email} />
          <span className="truncate text-[15px] font-semibold tracking-tight">
            {name !== '' ? name : email}
          </span>
        </div>
        <nav aria-label="Menú" className="flex flex-col gap-0.5">
          <NavLinks compact={false} base={base} />
        </nav>
        <div className="mt-auto flex items-center gap-1">
          <div className="min-w-0 flex-1">
            {status !== null ? (
              <AssistantStatusCard status={status} href={`${base}/ajustes`} />
            ) : null}
          </div>
          <LogoutButton />
        </div>
      </aside>

      <header className="material sticky top-0 z-20 flex items-center gap-1 overflow-x-auto border-b border-neutral-200/70 bg-neutral-100/80 px-2 py-2 backdrop-blur-xl sm:px-3 md:hidden">
        {viewAs === undefined ? null : <BackToAdmin compact />}
        <NavLinks compact base={base} />
        <div className="ml-auto">
          <LogoutButton />
        </div>
      </header>
    </>
  );
}
