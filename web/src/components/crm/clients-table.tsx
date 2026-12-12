'use client';

// The clients table (owner, 2026-12-10): name, age, dependents, income, insurers and ramos (no phone under the name). Policies, their
// state and number live in the Pólizas tab; everything else is in the panel that opens on click. A row is
// a real link (cmd+click opens a tab) but a plain click opens the panel at once, and hovering prefetches.
import type { JSX, MouseEvent } from 'react';
import type { ClientRow } from '@/lib/crm/clients-data';
import { INCOME_RANGES } from '@/lib/crm/profile-questions';
import { LINES } from '@/types';
import { Avatar } from './avatar';
import { contactPhone, formatPhone } from './format';
import { InsurerTag } from './insurer-badge';

const COLUMNS = ['Nombre', 'Edad', 'Dependientes', 'Ingreso', 'Aseguradoras', 'Ramos'];

const NONE = <span className="text-neutral-300">—</span>;

const lineLabel = (line: string): string => LINES.find((l) => l.value === line)?.label ?? line;

const incomeLabel = (range: string | null | undefined): string | null =>
  range == null ? null : (INCOME_RANGES.find(([value]) => value === range)?.[1] ?? range);

function Tags({ items }: { items: readonly string[] }): JSX.Element {
  if (items.length === 0) return NONE;
  return (
    <div className="flex flex-wrap gap-1">
      {items.map((item) => (
        <span
          key={item}
          className="rounded-md bg-neutral-100 px-1.5 py-0.5 text-[12.5px] whitespace-nowrap text-neutral-700"
        >
          {item}
        </span>
      ))}
    </div>
  );
}

interface RowProps {
  client: ClientRow;
  href: string;
  open: boolean;
  onOpen: (id: string) => void;
  onPrefetch: (id: string) => void;
}

function Row({ client: c, href, open, onOpen, onPrefetch }: RowProps): JSX.Element {
  function click(e: MouseEvent<HTMLAnchorElement>): void {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return; // new tab: let the browser do it
    e.preventDefault();
    onOpen(c.id);
  }
  const rawPhone = contactPhone(c);
  const phone = formatPhone(rawPhone);
  return (
    <tr
      onPointerEnter={() => {
        onPrefetch(c.id);
      }}
      className={`relative transition-colors active:bg-neutral-100 ${open ? 'bg-neutral-50' : 'hover:bg-neutral-50/70'}`}
    >
      <td className="py-2.5 pr-4 pl-5">
        <div className="flex items-center gap-3">
          <Avatar name={c.name} fallback={rawPhone ?? ''} />
          <div className="min-w-0">
            <a
              href={href}
              onClick={click}
              onFocus={() => {
                onPrefetch(c.id);
              }}
              className="block truncate font-medium text-neutral-900 outline-none after:absolute after:inset-0 focus-visible:underline"
            >
              {c.name !== '' ? c.name : phone}
            </a>
          </div>
        </div>
      </td>
      <td className="px-4 py-2.5 text-neutral-600 tabular-nums">
        {c.age == null ? NONE : String(c.age)}
      </td>
      <td className="px-4 py-2.5 text-neutral-600 tabular-nums">
        {c.dependents == null ? NONE : String(c.dependents)}
      </td>
      <td className="px-4 py-2.5 whitespace-nowrap text-neutral-600">
        {incomeLabel(c.income_range) ?? NONE}
      </td>
      <td className="px-4 py-2.5">
        {c.insurers.length === 0 ? (
          NONE
        ) : (
          <div className="flex flex-wrap gap-1">
            {c.insurers.map((name) => (
              <InsurerTag key={name} name={name} />
            ))}
          </div>
        )}
      </td>
      <td className="py-2.5 pr-5 pl-4">
        <Tags items={(c.lines ?? []).map(lineLabel)} />
      </td>
    </tr>
  );
}

export function ClientsTable({
  clients,
  hrefFor,
  openId,
  onOpen,
  onPrefetch,
}: {
  clients: ClientRow[];
  hrefFor: (id: string) => string;
  openId: string | null;
  onOpen: (id: string) => void;
  onPrefetch: (id: string) => void;
}): JSX.Element {
  return (
    <table className="w-full text-left text-[14px]">
      <thead className="sticky top-0 z-10 bg-white/90 backdrop-blur">
        <tr className="border-b border-neutral-200/80">
          {COLUMNS.map((label, i) => (
            <th
              key={label}
              scope="col"
              className={`label-caps whitespace-nowrap py-2.5 font-medium text-neutral-400 ${
                i === 0 ? 'pr-4 pl-5' : i === COLUMNS.length - 1 ? 'pr-5 pl-4' : 'px-4'
              }`}
            >
              {label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y divide-neutral-100">
        {clients.map((c) => (
          <Row
            key={c.id}
            client={c}
            href={hrefFor(c.id)}
            open={openId === c.id}
            onOpen={onOpen}
            onPrefetch={onPrefetch}
          />
        ))}
      </tbody>
    </table>
  );
}
