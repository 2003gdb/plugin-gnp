'use client';

// The clients table: four columns. Everything else is in the panel that opens on click. A row is a real
// link (cmd+click opens a tab) but a plain click opens the panel at once, and hovering prefetches it.
import type { JSX, MouseEvent } from 'react';
import type { CrmStage } from '@insurance-agent-platform/contracts';
import type { ClientRow } from '@/lib/crm/clients-data';
import type { RowPolicy } from '@/lib/crm/portfolio-types';
import { CLIENT_TYPES } from '@/types';
import type { ClientType } from '@/types';
import { Avatar, Pill, type Tone } from './avatar';
import { CASE_STAGE } from './case-labels';
import { daysUntil, formatDay, formatPhone } from './format';

const TYPE_TONE: Record<ClientType, Tone> = {
  prospecto: 'blue',
  cliente: 'green',
  antiguo_cliente: 'gray',
};

// The bot's stages, in the order a sale moves; amber where César has to act.
const STAGE_TONE: Record<CrmStage, Tone> = {
  nuevo: 'blue',
  en_proceso: 'violet',
  listo: 'amber',
  requiere_agente: 'amber',
  cotizado: 'green',
  cerrado: 'gray',
};

const typeLabel = (t: ClientType): string => CLIENT_TYPES.find((x) => x.value === t)?.label ?? t;
/** "MENSUAL" -> "Mensual". */
const sentence = (text: string): string => text.charAt(0) + text.slice(1).toLowerCase();

const COLUMNS = ['Nombre', 'Tipo', 'Etapa', 'Póliza'];

const NONE = <span className="text-neutral-300">—</span>;

/** Within this many days a policy is about to end: renewing it is the next sale. */
const SOON = 30;

function ending(endOn: string): { text: string; soon: boolean } {
  const days = daysUntil(endOn);
  if (days > SOON) return { text: `vence ${formatDay(endOn)}`, soon: false };
  if (days === 0) return { text: 'vence hoy', soon: true };
  if (days === 1) return { text: 'vence mañana', soon: true };
  return { text: `vence en ${String(days)} días`, soon: true };
}

function Policy({ policy }: { policy: RowPolicy | null }): JSX.Element {
  if (policy === null) return NONE;
  const end = ending(policy.end_on);
  const detail = [policy.number, policy.payment === null ? null : sentence(policy.payment)].filter(
    (x) => x !== null,
  );
  return (
    <div className="whitespace-nowrap">
      <p>
        {policy.insurer} ·{' '}
        <span className={end.soon ? 'font-medium text-amber-700' : undefined}>{end.text}</span>
        {policy.more > 0 ? (
          <span className="ml-1.5 text-neutral-400">+{String(policy.more)}</span>
        ) : null}
      </p>
      {detail.length > 0 ? (
        <p className="text-xs text-neutral-500 tabular-nums">{detail.join(' · ')}</p>
      ) : null}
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
        <Pill tone={TYPE_TONE[c.client_type]}>{typeLabel(c.client_type)}</Pill>
      </td>
      <td className="px-4 py-2.5">
        {c.stage === null ? NONE : <Pill tone={STAGE_TONE[c.stage]}>{CASE_STAGE[c.stage]}</Pill>}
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
