import Link from 'next/link';
import type { JSX } from 'react';
import { formatPhone, formatShortDate, stageLabel } from '@/components/crm/format';
import { createClient } from '@/lib/supabase/server';
import { logger } from '@/platform/logger';
import { STAGES } from '@/types';
import type { Contact, Stage } from '@/types';

function parseStage(value: string | string[] | undefined): Stage | null {
  return STAGES.find((s) => s.value === value)?.value ?? null;
}

interface FilterLinkProps {
  href: string;
  active: boolean;
  children: string;
}

function FilterLink({ href, active, children }: FilterLinkProps): JSX.Element {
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

type ContactRowData = Pick<
  Contact,
  'id' | 'name' | 'wa_id' | 'stage' | 'bot_paused' | 'last_message_at'
> & { last_sent_message: { created_at: string }[] };

function DateCell({ iso }: { iso: string | null | undefined }): JSX.Element {
  return (
    <td className="whitespace-nowrap px-4 py-3 text-neutral-500">
      {iso !== null && iso !== undefined && iso !== '' ? formatShortDate(iso) : '—'}
    </td>
  );
}

function ContactRow({ contact: c }: { contact: ContactRowData }): JSX.Element {
  const hasName = c.name !== '';
  return (
    <tr className="relative hover:bg-neutral-50">
      <td className="max-w-48 truncate px-4 py-3 font-medium">
        <Link href={`/clientes/${c.id}`} className="after:absolute after:inset-0">
          {hasName ? c.name : formatPhone(c.wa_id)}
        </Link>
      </td>
      <td className="whitespace-nowrap px-4 py-3 text-neutral-600">
        {hasName ? formatPhone(c.wa_id) : '—'}
      </td>
      <td className="whitespace-nowrap px-4 py-3">{stageLabel(c.stage)}</td>
      <td className="whitespace-nowrap px-4 py-3">
        {c.bot_paused ? (
          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-800">
            Pausado
          </span>
        ) : (
          <span className="text-neutral-500">Activo</span>
        )}
      </td>
      <DateCell iso={c.last_message_at} />
      <DateCell iso={c.last_sent_message[0]?.created_at} />
    </tr>
  );
}

const COLUMNS = ['Nombre', 'Teléfono', 'Etapa', 'Bot', 'Último mensaje', 'Último contacto'];

export default async function ClientesPage({
  searchParams,
}: PageProps<'/clientes'>): Promise<JSX.Element> {
  const stage = parseStage((await searchParams)['etapa']);
  const supabase = await createClient();
  // last_sent_message: newest message we sent, by the bot or the agent (one per contact).
  let query = supabase
    .from('contacts')
    .select(
      'id, name, wa_id, stage, bot_paused, last_message_at, created_at, last_sent_message:messages(created_at)',
    )
    .in('messages.sender', ['bot', 'agent'])
    .order('created_at', { referencedTable: 'messages', ascending: false })
    .limit(1, { referencedTable: 'messages' })
    .order('last_message_at', { ascending: false, nullsFirst: false })
    .order('created_at', { ascending: false });
  if (stage !== null) query = query.eq('stage', stage);
  const { data: contacts, error } = await query;
  if (error !== null) {
    logger.error('clientes_list_failed', { error });
    throw new Error('No se pudieron cargar tus clientes.');
  }

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-semibold">Clientes</h1>

      <div className="flex flex-col gap-5 md:flex-row md:items-start">
        <nav
          aria-label="Filtrar por etapa"
          className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1 md:mx-0 md:w-36 md:shrink-0 md:flex-col md:gap-1 md:overflow-visible md:px-0"
        >
          <FilterLink href="/clientes" active={stage === null}>
            Todos
          </FilterLink>
          {STAGES.map((s) => (
            <FilterLink key={s.value} href={`/clientes?etapa=${s.value}`} active={stage === s.value}>
              {s.label}
            </FilterLink>
          ))}
        </nav>

        <div className="min-w-0 flex-1">
          {contacts.length === 0 ? (
            <p className="py-10 text-center text-neutral-500">
              {stage !== null
                ? 'No hay clientes en esta etapa.'
                : 'Aún no tienes clientes. Cuando alguien escriba a tu WhatsApp aparecerá aquí.'}
            </p>
          ) : (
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
                  {contacts.map((c) => (
                    <ContactRow key={c.id} contact={c} />
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
