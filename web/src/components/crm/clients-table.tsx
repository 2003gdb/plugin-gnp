'use client';

// The clients table: five columns. Everything else is in the panel that opens on click. A row is a real
// link (cmd+click opens a tab) but a plain click opens the panel at once, and hovering prefetches it.
import type { JSX, MouseEvent } from 'react';
import type { ClientRow } from '@/lib/crm/clients-data';
import { CLIENT_TYPES, LINES } from '@/types';
import type { ClientType, Stage } from '@/types';
import { Avatar, Pill } from './avatar';
import type { Tone } from './avatar';
import { formatPhone, formatShortDate, stageLabel } from './format';

const STAGE_TONE: Record<Stage, Tone> = {
  nuevo: 'blue',
  en_proceso: 'violet',
  listo: 'amber',
  cotizado: 'green',
  cerrado: 'gray',
};

const typeLabel = (t: ClientType): string => CLIENT_TYPES.find((x) => x.value === t)?.label ?? t;
const lineLabel = (l: string): string => LINES.find((x) => x.value === l)?.label ?? l;

const COLUMNS = [
  'Agenda comercial',
  'Etapa anterior',
  'Relación',
  'Ramos de interés',
  'Contacto anterior',
];

interface RowProps {
  client: ClientRow;
  href: string;
  open: boolean;
  onOpen: (id: string) => void;
  onPrefetch: (id: string) => void;
}

function Row({ client: c, href, open, onOpen, onPrefetch }: RowProps): JSX.Element {
  const last = c.last_contact_at;
  function click(e: MouseEvent<HTMLAnchorElement>): void {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return; // new tab: let the browser do it
    e.preventDefault();
    onOpen(c.id);
  }
  const phone = formatPhone(c.wa_id);
  return (
    <tr
      onPointerEnter={() => {
        onPrefetch(c.id);
      }}
      className={`relative transition-colors active:bg-neutral-100 ${open ? 'bg-neutral-50' : 'hover:bg-neutral-50/70'}`}
    >
      <td className="py-2.5 pr-4 pl-5">
        <div className="flex items-center gap-3">
          <Avatar name={c.name} fallback={c.wa_id ?? ''} />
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
            {c.name !== '' ? <p className="truncate text-xs text-neutral-500">{phone}</p> : null}
          </div>
        </div>
      </td>
      <td className="px-4 py-2.5">
        <Pill tone={STAGE_TONE[c.stage]}>{stageLabel(c.stage)}</Pill>
      </td>
      <td className="whitespace-nowrap px-4 py-2.5 text-neutral-600">{typeLabel(c.client_type)}</td>
      <td className="px-4 py-2.5 text-neutral-600">
        {c.lines.length === 0 ? (
          <span className="text-neutral-300">—</span>
        ) : (
          <span className="line-clamp-1">{c.lines.map(lineLabel).join(', ')}</span>
        )}
      </td>
      <td className="whitespace-nowrap py-2.5 pr-5 pl-4 text-neutral-500 tabular-nums">
        {last !== null ? formatShortDate(last) : <span className="text-neutral-300">—</span>}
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
