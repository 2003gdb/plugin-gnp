// One month: its prima neta and commission, and the policies that pay that month (owner, 2026-12-13:
// "keep the table"). A client's name opens their card on Pólizas.
import Link from 'next/link';
import type { JSX, MouseEvent } from 'react';
import { InsurerTag } from '@/components/crm/insurer-badge';
import { ChevronIcon } from '@/components/crm/icons';
import type { ReceiptStatus } from '@/lib/finance/collected';
import type { MonthData, MonthRow, PolicyView } from '@/lib/finance/months';
import { CommissionSummary } from './commission-summary';
import { formatPesos, monthLabel } from './money';

const NONE = <span className="text-neutral-300">—</span>;

const frequencyLabel = (raw: string | null): string | null => {
  const clean = (raw ?? '').trim().toLowerCase();
  return clean === '' ? null : clean.charAt(0).toUpperCase() + clean.slice(1);
};

type OnSelect = (month: string, e: MouseEvent<HTMLAnchorElement>) => void;
/** A client's name: a link to Clientes (new tab still works) whose plain click opens the card here. */
export interface ClientLink {
  href: (contactId: string) => string;
  onOpen: (contactId: string, name: string, e: MouseEvent<HTMLAnchorElement>) => void;
}

function MonthNav(props: {
  month: string;
  prev: string;
  next: string;
  hrefFor: (month: string) => string;
  onSelect: OnSelect;
}): JSX.Element {
  const step =
    'grid size-7 place-items-center rounded-md text-neutral-500 transition-colors hover:bg-neutral-100 hover:text-neutral-900 focus-visible:ring-2 focus-visible:ring-neutral-400 outline-none';
  return (
    <div className="flex items-center gap-1">
      <Link
        href={props.hrefFor(props.prev)}
        scroll={false}
        onClick={(e) => {
          props.onSelect(props.prev, e);
        }}
        aria-label="Mes anterior"
        className={step}
      >
        <span className="rotate-180">
          <ChevronIcon />
        </span>
      </Link>
      <h2 className="min-w-36 text-center text-[15px] font-semibold first-letter:uppercase">
        {monthLabel(props.month)}
      </h2>
      <Link
        href={props.hrefFor(props.next)}
        scroll={false}
        onClick={(e) => {
          props.onSelect(props.next, e);
        }}
        aria-label="Mes siguiente"
        className={step}
      >
        <ChevronIcon />
      </Link>
    </div>
  );
}

function Row(props: { row: MonthRow; policy: PolicyView; client: ClientLink }): JSX.Element {
  const { row, policy, client } = props;
  const contactId = policy.contactId;
  const discount = row.status === 'descuento';
  const muted = discount
    ? 'text-red-700'
    : row.status === 'cobrado'
      ? 'text-neutral-700'
      : 'text-neutral-400';
  return (
    <tr className="transition-colors hover:bg-neutral-50/70">
      <td className="max-w-64 py-2.5 pr-4 pl-5">
        <span className="flex items-center gap-2">
          {contactId === null ? (
            <span className="truncate font-medium text-neutral-900">
              {policy.clientName !== '' ? policy.clientName : 'Sin cliente'}
            </span>
          ) : (
            <Link
              href={client.href(contactId)}
              onClick={(e) => {
                client.onOpen(contactId, policy.clientName, e);
              }}
              className="truncate font-medium text-neutral-900 outline-none hover:underline focus-visible:underline"
            >
              {policy.clientName}
            </Link>
          )}
          <StatusTag status={row.status} />
        </span>
      </td>
      <td className="px-4 py-2.5">
        <InsurerTag name={policy.insurer} />
      </td>
      <td className="hidden px-4 py-2.5 whitespace-nowrap text-neutral-600 md:table-cell">
        {frequencyLabel(policy.paymentFrequency) ?? NONE}
      </td>
      <td
        className={`px-4 py-2.5 text-right whitespace-nowrap tabular-nums ${muted}`}
        title={discount ? 'Prima neta que se le regresa al cliente' : undefined}
      >
        {row.netPremium > 0 ? formatPesos(row.netPremium) : NONE}
      </td>
      <td className={`py-2.5 pr-5 pl-4 text-right whitespace-nowrap tabular-nums ${muted}`}>
        {formatPesos(row.commission)}
        {row.estimated ? (
          <span
            className="ml-1.5 text-[11.5px] text-neutral-400"
            title={discount ? '10% de la prima neta que se regresa' : '10% de la prima neta'}
          >
            estimada
          </span>
        ) : null}
      </td>
    </tr>
  );
}

const HEAD = [
  ['Cliente', 'pr-4 pl-5 text-left'],
  ['Aseguradora', 'px-4 text-left'],
  ['Forma de pago', 'hidden px-4 text-left md:table-cell'],
  ['Prima neta', 'px-4 text-right'],
  ['Comisión', 'pr-5 pl-4 text-right'],
] as const;

const TAGS: Record<ReceiptStatus, [string, string]> = {
  cobrado: ['Cobrado', 'bg-emerald-50 text-emerald-700'],
  por_cobrar: ['Por cobrar', 'bg-neutral-100 text-neutral-600'],
  sin_reporte: ['Sin reporte', 'bg-neutral-100 text-neutral-500'],
  si_renueva: ['Si renueva', 'bg-neutral-100 text-neutral-500'],
  descuento: ['Descuento', 'bg-red-50 text-red-700'],
};

function StatusTag({ status }: { status: ReceiptStatus }): JSX.Element {
  const [label, tone] = TAGS[status];
  return <span className={`shrink-0 rounded-md px-1.5 py-0.5 text-[11.5px] ${tone}`}>{label}</span>;
}

function Rows(props: {
  rows: readonly MonthRow[];
  policies: readonly PolicyView[];
  client: ClientLink;
}): JSX.Element {
  if (props.rows.length === 0) {
    return (
      <p className="px-5 py-12 text-center text-[14px] text-neutral-400">Sin cobros este mes</p>
    );
  }
  return (
    <table className="w-full text-[14px]">
      <thead>
        <tr className="border-b border-neutral-200/80">
          {HEAD.map(([label, pad]) => (
            <th
              key={label}
              scope="col"
              className={`label-caps py-2.5 font-medium whitespace-nowrap text-neutral-400 ${pad}`}
            >
              {label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y divide-neutral-100">
        {props.rows.map((row, i) => {
          const policy = props.policies[row.policy];
          if (policy === undefined) return null;
          return (
            <Row
              key={`${policy.id}:${String(i)}`}
              row={row}
              policy={policy}
              client={props.client}
            />
          );
        })}
      </tbody>
    </table>
  );
}

export function MonthTable(props: {
  data: MonthData;
  policies: readonly PolicyView[];
  prev: string;
  next: string;
  hrefFor: (month: string) => string;
  onSelect: OnSelect;
  client: ClientLink;
  uncounted: number;
}): JSX.Element {
  const totals = props.data;
  return (
    <section aria-label={`Cobros de ${monthLabel(totals.month)}`} className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <MonthNav
          month={totals.month}
          prev={props.prev}
          next={props.next}
          hrefFor={props.hrefFor}
          onSelect={props.onSelect}
        />
        <CommissionSummary totals={totals} netPremium={totals.netPremium} />
      </div>
      <div className="overflow-x-auto rounded-xl border border-neutral-200/80">
        <Rows rows={totals.rows} policies={props.policies} client={props.client} />
      </div>
      {props.uncounted > 0 ? (
        <p className="text-[13px] text-neutral-400">
          {props.uncounted === 1
            ? '1 póliza sin prima o sin fechas no cuenta.'
            : `${String(props.uncounted)} pólizas sin prima o sin fechas no cuentan.`}
        </p>
      ) : null}
    </section>
  );
}
