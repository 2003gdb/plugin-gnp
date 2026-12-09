'use client';

// The clients table: four columns. Everything else is in the panel that opens on click. A row is a real
// link (cmd+click opens a tab) but a plain click opens the panel at once, and hovering prefetches it.
import type { JSX, MouseEvent } from 'react';
import {
  RENEWAL_WINDOW_DAYS,
  URGENT_RENEWAL_DAYS,
  type PortfolioState,
} from '@/lib/crm/carrier-status';
import type { ClientRow } from '@/lib/crm/clients-data';
import type { RowPolicy } from '@/lib/crm/portfolio-types';
import { Avatar, Pill, type Tone } from './avatar';
import { contactPhone, daysUntil, formatDay, formatPhone } from './format';

const OPEN_QUOTE = {
  cotizando: { label: 'Cotizando', tone: 'blue' },
  cotizada: { label: 'Cotizada', tone: 'violet' },
} as const;

/** "MENSUAL" -> "Mensual". */
const sentence = (text: string): string => text.charAt(0) + text.slice(1).toLowerCase();

const COLUMNS = ['Nombre', 'Estado', 'Cotización', 'Póliza'];

const NONE = <span className="text-neutral-300">—</span>;

function isUrgentPortfolioRow(client: ClientRow): boolean {
  if (client.urgencyReason === 'Rechazo') return true;
  return (
    client.urgencyDays !== null &&
    client.urgencyDays !== undefined &&
    client.urgencyDays <= URGENT_RENEWAL_DAYS
  );
}

function portfolioPill(client: ClientRow): { readonly tone: Tone; readonly label: string } {
  const state: PortfolioState = client.portfolioState ?? 'sin_datos';
  switch (state) {
    case 'por_renovar':
      return {
        tone: isUrgentPortfolioRow(client) ? 'red' : 'amber',
        label: client.urgencyReason ?? 'Por renovar',
      };
    case 'cancelada':
      return { tone: 'red', label: 'Cancelada' };
    case 'bien':
      return { tone: 'green', label: 'Bien' };
    case 'sin_datos':
      return { tone: 'gray', label: 'Sin datos' };
  }
}

function ending(endOn: string): { text: string; soon: boolean } {
  const days = daysUntil(endOn);
  if (days > RENEWAL_WINDOW_DAYS) return { text: `vence ${formatDay(endOn)}`, soon: false };
  if (days === 0) return { text: 'vence hoy', soon: true };
  if (days === 1) return { text: 'vence mañana', soon: true };
  return { text: `vence en ${String(days)} días`, soon: true };
}

function policyStatusTag(policy: RowPolicy): { text: string; soon: boolean } | null {
  if (policy.possibleCancellation) return { text: 'Posible cancelación', soon: true };
  return policy.end_on === null ? null : ending(policy.end_on);
}

function policySubline(policy: RowPolicy, hasStatus: boolean): string | null {
  const parts = [
    hasStatus ? policy.number : null,
    policy.payment === null ? null : sentence(policy.payment),
  ].filter((part) => part !== null);
  return parts.length > 0 ? parts.join(' · ') : null;
}

function Policy({ policy }: { policy: RowPolicy | null }): JSX.Element {
  if (policy === null) return NONE;
  const end = policyStatusTag(policy);
  const subline = policySubline(policy, end !== null);
  return (
    <div className="whitespace-nowrap">
      <p>
        {policy.insurer}
        {end !== null ? (
          <>
            {' · '}
            <span className={end.soon ? 'font-medium text-amber-700' : undefined}>{end.text}</span>
          </>
        ) : policy.number !== null ? (
          <span className="tabular-nums">{` · ${policy.number}`}</span>
        ) : null}
        {policy.more > 0 ? (
          <span className="ml-1.5 text-neutral-400">+{String(policy.more)}</span>
        ) : null}
      </p>
      {subline !== null ? <p className="text-xs text-neutral-500 tabular-nums">{subline}</p> : null}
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
  const quote = c.quoteStatus === null ? null : OPEN_QUOTE[c.quoteStatus];
  const status = portfolioPill(c);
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
            {c.name !== '' ? <p className="truncate text-xs text-neutral-500">{phone}</p> : null}
          </div>
        </div>
      </td>
      <td className="px-4 py-2.5">
        <Pill tone={status.tone}>{status.label}</Pill>
      </td>
      <td className="px-4 py-2.5">
        {quote === null ? NONE : <Pill tone={quote.tone}>{quote.label}</Pill>}
      </td>
      <td className="py-2.5 pr-5 pl-4 text-neutral-600">
        <Policy policy={c.policy} />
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
