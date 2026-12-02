'use client';

// Above both demo animations: a segmented control to go from one demo to the other.
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { JSX } from 'react';

const DEMOS = [
  { href: '/demo', label: 'WhatsApp' },
  { href: '/demo/crm', label: 'CRM' },
] as const;

export function DemoSwitch(): JSX.Element {
  const path = usePathname();
  return (
    <nav aria-label="Demos" className="flex rounded-full bg-neutral-200/70 p-1">
      {DEMOS.map(({ href, label }) => {
        const active = path === href;
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? 'page' : undefined}
            className={`press flex h-8 items-center rounded-full px-4 text-[13px] font-medium transition-colors focus-visible:ring-2 focus-visible:ring-neutral-900/20 focus-visible:outline-none ${
              active
                ? 'bg-white text-neutral-900 shadow-sm'
                : 'text-neutral-500 hover:text-neutral-900'
            }`}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
