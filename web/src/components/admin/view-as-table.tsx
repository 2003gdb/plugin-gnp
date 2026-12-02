'use client';

// The agent's own clients table, read-only: a click opens the client below through the URL.
import { useRouter } from 'next/navigation';
import type { JSX } from 'react';
import { ClientsTable } from '@/components/crm/clients-table';
import type { ClientRow } from '@/lib/crm/clients-data';

export function ViewAsTable({
  clients,
  base,
  q,
  openId,
}: {
  clients: ClientRow[];
  base: string;
  q: string;
  openId: string | null;
}): JSX.Element {
  const router = useRouter();
  const hrefFor = (id: string): string => `${base}?${new URLSearchParams({ q, c: id }).toString()}`;
  return (
    <ClientsTable
      clients={clients}
      hrefFor={hrefFor}
      openId={openId}
      onOpen={(id) => {
        router.push(hrefFor(id), { scroll: false });
      }}
      onPrefetch={() => undefined}
    />
  );
}
