'use client';

// The "Por atender" list: who, why and since when they wait, longest waiting first. A row opens the
// client panel like the clients table does (cmd+click opens a tab).
import type { JSX, MouseEvent } from 'react';
import { REASON_LABEL, type AttentionInfo, type Reason } from '@/lib/crm/attention-reasons';
import type { ClientRow } from '@/lib/crm/clients-data';
import { Avatar, Pill, type Tone } from './avatar';
import { contactPhone, formatPhone, formatShortDate } from './format';

const TONE: Record<Reason, Tone> = { te_busca: 'amber', cotizar: 'green', pausa: 'gray' };
const COLUMNS = ['Cliente', 'Motivo', 'Esperando desde'];

function Row(props: {
  client: ClientRow;
  info: AttentionInfo | undefined;
  href: string;
  open: boolean;
  onOpen: (id: string) => void;
}): JSX.Element {
  const { client: c, info } = props;
  const rawPhone = contactPhone(c);
  const phone = formatPhone(rawPhone);
  function click(e: MouseEvent<HTMLAnchorElement>): void {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    props.onOpen(c.id);
  }
  return (
    <tr className={`relative ${props.open ? 'bg-neutral-50' : 'hover:bg-neutral-50/70'}`}>
      <td className="py-2.5 pr-4 pl-5">
        <div className="flex items-center gap-3">
          <Avatar name={c.name} fallback={rawPhone ?? ''} />
          <div className="min-w-0">
            <a
              href={props.href}
              onClick={click}
              className="block truncate font-medium text-neutral-900 outline-none after:absolute after:inset-0 focus-visible:underline"
            >
              {c.name !== '' ? c.name : phone}
            </a>
            {c.name !== '' ? <p className="truncate text-xs text-neutral-500">{phone}</p> : null}
          </div>
        </div>
      </td>
      <td className="px-4 py-2.5">
        {info === undefined ? null : (
          <Pill tone={TONE[info.reason]}>{REASON_LABEL[info.reason]}</Pill>
        )}
      </td>
      <td className="whitespace-nowrap py-2.5 pr-5 pl-4 text-neutral-500 tabular-nums">
        {info === undefined || info.since === null ? '—' : formatShortDate(info.since)}
      </td>
    </tr>
  );
}

export function AttentionTable(props: {
  clients: ClientRow[];
  info: Readonly<Record<string, AttentionInfo>>;
  hrefFor: (id: string) => string;
  openId: string | null;
  onOpen: (id: string) => void;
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
        {props.clients.map((c) => (
          <Row
            key={c.id}
            client={c}
            info={props.info[c.id]}
            href={props.hrefFor(c.id)}
            open={props.openId === c.id}
            onOpen={props.onOpen}
          />
        ))}
      </tbody>
    </table>
  );
}
