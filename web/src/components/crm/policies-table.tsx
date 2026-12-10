'use client';

// The Pólizas tab: one row per policy (owner, 2026-12-10): client first, policy number with its copy
// button, ramo, insurer, state and end date last. A click opens the client's panel, like the clients
// table; the copy button sits above the row link.
import type { JSX, MouseEvent } from 'react';
import { URGENT_RENEWAL_DAYS } from '@/lib/crm/carrier-status';
import type { ClientRow } from '@/lib/crm/clients-data';
import type { PolicyListRow } from '@/lib/crm/policies-list';
import { formatPolicyNumber } from '@/lib/crm/policy-number';
import { LINES } from '@/types';
import { Pill, type Tone } from './avatar';
import { CopyPolicyButton } from './copy-policy-button';
import { formatDay, formatPhone } from './format';

const COLUMNS = ['Cliente', 'Póliza', 'Ramo', 'Aseguradora', 'Estado', 'Vence'];

const NONE = <span className="text-neutral-300">—</span>;

function statePill(row: PolicyListRow): { readonly tone: Tone; readonly label: string } {
  switch (row.state) {
    case 'por_renovar': {
      const urgent =
        row.urgencyReason === 'Rechazo' ||
        (row.urgencyDays !== null && row.urgencyDays <= URGENT_RENEWAL_DAYS);
      return { tone: urgent ? 'red' : 'amber', label: row.urgencyReason ?? 'Por renovar' };
    }
    case 'cancelada':
      return { tone: 'red', label: 'Cancelada' };
    case 'bien':
      return { tone: 'green', label: 'Bien' };
    case 'sin_datos':
      return { tone: 'gray', label: 'Sin datos' };
  }
}

const lineLabel = (line: string | null): string | null =>
  line === null ? null : (LINES.find((l) => l.value === line)?.label ?? line);

interface RowProps {
  row: PolicyListRow;
  href: string;
  open: boolean;
  onOpen: (contactId: string) => void;
  onPrefetch: (contactId: string) => void;
}

function Row({ row, href, open, onOpen, onPrefetch }: RowProps): JSX.Element {
  function click(e: MouseEvent<HTMLAnchorElement>): void {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return; // new tab: let the browser do it
    e.preventDefault();
    onOpen(row.contactId);
  }
  const phone = formatPhone(row.phone ?? row.waId);
  const number = row.number === null ? null : formatPolicyNumber(row.number);
  const line = lineLabel(row.line);
  const state = statePill(row);
  return (
    <tr
      onPointerEnter={() => {
        onPrefetch(row.contactId);
      }}
      className={`relative transition-colors active:bg-neutral-100 ${open ? 'bg-neutral-50' : 'hover:bg-neutral-50/70'}`}
    >
      <td className="py-2.5 pr-4 pl-5">
        <a
          href={href}
          onClick={click}
          onFocus={() => {
            onPrefetch(row.contactId);
          }}
          className="block truncate font-medium text-neutral-900 outline-none after:absolute after:inset-0 focus-visible:underline"
        >
          {row.clientName !== '' ? row.clientName : phone}
        </a>
        {row.clientName !== '' ? (
          <p className="truncate text-xs text-neutral-500">{phone}</p>
        ) : null}
      </td>
      <td className="px-4 py-2.5 whitespace-nowrap text-neutral-700 tabular-nums">
        {number === null ? (
          NONE
        ) : (
          <>
            {number}
            <CopyPolicyButton number={number} />
          </>
        )}
      </td>
      <td className="px-4 py-2.5 whitespace-nowrap text-neutral-600">{line ?? NONE}</td>
      <td className="px-4 py-2.5 whitespace-nowrap text-neutral-600">{row.insurer}</td>
      <td className="px-4 py-2.5">
        <Pill tone={state.tone}>{state.label}</Pill>
      </td>
      <td className="py-2.5 pr-5 pl-4 whitespace-nowrap text-neutral-600 tabular-nums">
        {row.endOn === null ? NONE : formatDay(row.endOn)}
      </td>
    </tr>
  );
}

export function PoliciesTable({
  policies,
  hrefFor,
  openId,
  onOpen,
  onPrefetch,
}: {
  policies: readonly PolicyListRow[];
  hrefFor: (contactId: string) => string;
  openId: string | null;
  onOpen: (contactId: string) => void;
  onPrefetch: (contactId: string) => void;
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
        {policies.map((row) => (
          <Row
            key={row.id}
            row={row}
            href={hrefFor(row.contactId)}
            open={openId === row.contactId}
            onOpen={onOpen}
            onPrefetch={onPrefetch}
          />
        ))}
      </tbody>
    </table>
  );
}

/** The panel header for a client opened from the Pólizas tab, before their details load. */
export function policySummary(
  policies: readonly PolicyListRow[] | undefined,
  contactId: string,
): ClientRow | undefined {
  const row = policies?.find((p) => p.contactId === contactId);
  if (row === undefined) return undefined;
  const insurers = [
    ...new Set(policies?.filter((p) => p.contactId === contactId).map((p) => p.insurer)),
  ];
  return {
    id: contactId,
    name: row.clientName,
    wa_id: row.waId,
    phone: row.phone,
    client_type: row.clientType,
    insurers,
    policy: null,
  };
}
