// The clients table and its filters (stage and client type), for /clientes.
import Link from 'next/link';
import type { JSX } from 'react';
import { CLIENT_TYPES, LINES, STAGES } from '@/types';
import type { ClientType, Contact, Stage } from '@/types';
import { formatDay, formatPhone, formatShortDate, stageLabel } from './format';

export type ClientRow = Pick<
  Contact,
  | 'id'
  | 'name'
  | 'wa_id'
  | 'stage'
  | 'client_type'
  | 'lines'
  | 'next_contact_on'
  | 'policy_number'
  | 'policy_start_on'
  | 'coverage'
  | 'bot_paused'
> & { last_sent_message: { created_at: string }[] };

export interface ClientFilters {
  stage: Stage | null;
  type: ClientType | null;
}

const COLUMNS = [
  'Nombre',
  'Tipo',
  'Etapa',
  'Ramo',
  'Último contacto',
  'Próximo contacto',
  'Póliza',
  'Inicio',
  'Coberturas',
  'Bot',
];

/** /clientes with these filters; `null` drops one. */
function filterHref({ stage, type }: ClientFilters): string {
  const params = new URLSearchParams();
  if (stage !== null) params.set('etapa', stage);
  if (type !== null) params.set('tipo', type);
  const query = params.toString();
  return query === '' ? '/clientes' : `/clientes?${query}`;
}

function FilterLink({
  href,
  active,
  children,
}: {
  href: string;
  active: boolean;
  children: string;
}): JSX.Element {
  return (
    <Link
      href={href}
      aria-current={active ? 'page' : undefined}
      className={`shrink-0 rounded-full border px-4 py-2 text-sm md:rounded-lg md:border-0 md:px-3 ${
        active
          ? 'border-neutral-900 bg-neutral-900 text-white'
          : 'border-neutral-300 bg-white text-neutral-700 md:bg-transparent md:hover:bg-neutral-100'
      }`}
    >
      {children}
    </Link>
  );
}

function FilterGroup<T extends string>({
  label,
  options,
  current,
  hrefFor,
}: {
  label: string;
  options: { value: T; label: string }[];
  current: T | null;
  hrefFor: (value: T | null) => string;
}): JSX.Element {
  return (
    <nav
      aria-label={label}
      className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1 md:mx-0 md:flex-col md:gap-1 md:overflow-visible md:px-0"
    >
      <p className="hidden px-3 pb-1 text-xs font-medium uppercase tracking-wide text-neutral-500 md:block">
        {label}
      </p>
      <FilterLink href={hrefFor(null)} active={current === null}>
        Todos
      </FilterLink>
      {options.map((o) => (
        <FilterLink key={o.value} href={hrefFor(o.value)} active={current === o.value}>
          {o.label}
        </FilterLink>
      ))}
    </nav>
  );
}

export function ClientFiltersNav({ filters }: { filters: ClientFilters }): JSX.Element {
  return (
    <div className="flex flex-col gap-3 md:w-40 md:shrink-0 md:gap-5">
      <FilterGroup
        label="Etapa"
        options={STAGES}
        current={filters.stage}
        hrefFor={(stage) => filterHref({ ...filters, stage })}
      />
      <FilterGroup
        label="Tipo de cliente"
        options={CLIENT_TYPES}
        current={filters.type}
        hrefFor={(type) => filterHref({ ...filters, type })}
      />
    </div>
  );
}

function Cell({ children, wide = false }: { children: string; wide?: boolean }): JSX.Element {
  return (
    <td
      className={`px-4 py-3 text-neutral-600 ${wide ? 'max-w-56 truncate' : 'whitespace-nowrap'}`}
      title={wide ? children : undefined}
    >
      {children}
    </td>
  );
}

const typeLabel = (type: ClientType): string =>
  CLIENT_TYPES.find((t) => t.value === type)?.label ?? type;
const lineLabel = (line: string): string => LINES.find((l) => l.value === line)?.label ?? line;

function ClientRowView({ client: c }: { client: ClientRow }): JSX.Element {
  const lastContact = c.last_sent_message[0]?.created_at;
  return (
    <tr className="relative hover:bg-neutral-50">
      <td className="max-w-48 px-4 py-3">
        <Link
          href={`/clientes/${c.id}`}
          className="block truncate font-medium after:absolute after:inset-0"
        >
          {c.name !== '' ? c.name : formatPhone(c.wa_id)}
        </Link>
        {c.name !== '' ? (
          <span className="block truncate text-xs text-neutral-500">{formatPhone(c.wa_id)}</span>
        ) : null}
      </td>
      <Cell>{typeLabel(c.client_type)}</Cell>
      <td className="whitespace-nowrap px-4 py-3">{stageLabel(c.stage)}</td>
      <td className="px-4 py-3">
        {c.lines.length === 0 ? (
          <span className="text-neutral-400">—</span>
        ) : (
          <span className="flex flex-wrap gap-1">
            {c.lines.map((line) => (
              <span
                key={line}
                className="whitespace-nowrap rounded-full bg-neutral-100 px-2 py-0.5 text-xs text-neutral-700"
              >
                {lineLabel(line)}
              </span>
            ))}
          </span>
        )}
      </td>
      <Cell>{lastContact !== undefined ? formatShortDate(lastContact) : '—'}</Cell>
      <Cell>{c.next_contact_on !== null ? formatDay(c.next_contact_on) : '—'}</Cell>
      <Cell>{c.policy_number ?? '—'}</Cell>
      <Cell>{c.policy_start_on !== null ? formatDay(c.policy_start_on) : '—'}</Cell>
      <Cell wide>{c.coverage ?? '—'}</Cell>
      <td className="whitespace-nowrap px-4 py-3">
        {c.bot_paused ? (
          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-800">
            Pausado
          </span>
        ) : (
          <span className="text-neutral-500">Activo</span>
        )}
      </td>
    </tr>
  );
}

export function ClientsTable({ clients }: { clients: ClientRow[] }): JSX.Element {
  return (
    <div className="overflow-x-auto rounded-2xl border border-neutral-200 bg-white">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-neutral-200 text-xs uppercase tracking-wide text-neutral-500">
          <tr>
            {COLUMNS.map((label) => (
              <th key={label} scope="col" className="whitespace-nowrap px-4 py-3 font-medium">
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-neutral-200">
          {clients.map((c) => (
            <ClientRowView key={c.id} client={c} />
          ))}
        </tbody>
      </table>
    </div>
  );
}
