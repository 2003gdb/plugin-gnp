// The clients table: five columns. Everything else is in the panel that opens on click.
import Link from 'next/link';
import type { JSX } from 'react';
import { listHref } from '@/lib/crm/list-query';
import type { ListQuery } from '@/lib/crm/list-query';
import { CLIENT_TYPES, LINES } from '@/types';
import type { ClientType, Contact, Stage } from '@/types';
import { Avatar, Pill } from './avatar';
import type { Tone } from './avatar';
import { formatPhone, formatShortDate, stageLabel } from './format';

export type ClientRow = Pick<Contact, 'id' | 'name' | 'wa_id' | 'stage' | 'client_type' | 'lines'> & {
  last_sent_message: { created_at: string }[];
};

const STAGE_TONE: Record<Stage, Tone> = {
  nuevo: 'blue',
  en_proceso: 'violet',
  listo: 'amber',
  cotizado: 'green',
  cerrado: 'gray',
};

const typeLabel = (t: ClientType): string => CLIENT_TYPES.find((x) => x.value === t)?.label ?? t;
const lineLabel = (l: string): string => LINES.find((x) => x.value === l)?.label ?? l;

const COLUMNS = ['Nombre', 'Etapa', 'Tipo', 'Ramo', 'Último contacto'];

function Row({ client: c, href, open }: { client: ClientRow; href: string; open: boolean }): JSX.Element {
  const last = c.last_sent_message[0]?.created_at;
  const phone = formatPhone(c.wa_id);
  return (
    <tr className={`relative transition-colors ${open ? 'bg-neutral-50' : 'hover:bg-neutral-50/70'}`}>
      <td className="py-2.5 pr-4 pl-5">
        <div className="flex items-center gap-3">
          <Avatar name={c.name} fallback={c.wa_id} />
          <div className="min-w-0">
            <Link
              href={href}
              scroll={false}
              className="block truncate font-medium text-neutral-900 outline-none after:absolute after:inset-0 focus-visible:underline"
            >
              {c.name !== '' ? c.name : phone}
            </Link>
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
        {last !== undefined ? formatShortDate(last) : <span className="text-neutral-300">—</span>}
      </td>
    </tr>
  );
}

export function ClientsTable({
  clients,
  query,
  openId,
}: {
  clients: ClientRow[];
  query: ListQuery;
  openId: string | null;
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
          <Row key={c.id} client={c} href={listHref(query, c.id)} open={openId === c.id} />
        ))}
      </tbody>
    </table>
  );
}
