import type { JSX } from 'react';
import { ClientDrawer } from '@/components/crm/client-drawer';
import type { Tab } from '@/components/crm/client-drawer';
import { ClientsTable } from '@/components/crm/clients-table';
import { FilterBar, TypeTabs } from '@/components/crm/clients-toolbar';
import { toContactData } from '@/components/crm/contact-data';
import { formatMessageTime } from '@/components/crm/format';
import { listHref, parseListQuery, searchPattern } from '@/lib/crm/list-query';
import type { ListQuery } from '@/lib/crm/list-query';
import { createClient } from '@/lib/supabase/server';
import { logger } from '@/platform/logger';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MESSAGE_LIMIT = 200;

type Supabase = Awaited<ReturnType<typeof createClient>>;

async function loadClients(supabase: Supabase, query: ListQuery) {
  // last_sent_message: newest message we sent, by the bot or the agent (one per contact).
  let q = supabase
    .from('contacts')
    .select('id, name, wa_id, stage, client_type, lines, last_sent_message:messages(created_at)')
    .in('messages.sender', ['bot', 'agent'])
    .order('created_at', { referencedTable: 'messages', ascending: false })
    .limit(1, { referencedTable: 'messages' })
    .order('last_message_at', { ascending: false, nullsFirst: false })
    .order('created_at', { ascending: false });
  if (query.type !== null) q = q.eq('client_type', query.type);
  if (query.stage !== null) q = q.eq('stage', query.stage);
  const pattern = searchPattern(query.q);
  if (pattern !== null) q = q.or(`name.ilike.${pattern},wa_id.ilike.${pattern}`);
  const { data, error } = await q;
  if (error !== null) {
    logger.error('clientes_list_failed', { error });
    throw new Error('No se pudieron cargar tus clientes.');
  }
  return data;
}

async function loadClient(supabase: Supabase, id: string) {
  const [contactRes, messagesRes] = await Promise.all([
    supabase
      .from('contacts')
      .select(
        'id, name, wa_id, stage, data, client_type, lines, next_contact_on, policy_number, policy_start_on, coverage',
      )
      .eq('id', id)
      .maybeSingle(),
    supabase
      .from('messages')
      .select('id, sender, body, created_at, status, error')
      .eq('contact_id', id)
      .order('created_at', { ascending: false })
      .limit(MESSAGE_LIMIT),
  ]);
  if (contactRes.error !== null || messagesRes.error !== null) {
    logger.error('cliente_detail_failed', { error: contactRes.error ?? messagesRes.error });
    throw new Error('No se pudo cargar este cliente.');
  }
  // RLS hides other agents' contacts: a foreign id just opens nothing.
  if (contactRes.data === null) return null;
  const messages = [...messagesRes.data].reverse(); // oldest first
  const lastSent = messagesRes.data.find((m) => m.sender !== 'customer');
  return {
    contact: contactRes.data,
    messages,
    lastContact: lastSent !== undefined ? formatMessageTime(lastSent.created_at) : null,
  };
}

export default async function ClientesPage({
  searchParams,
}: PageProps<'/clientes'>): Promise<JSX.Element> {
  const params = await searchParams;
  const query = parseListQuery(params);
  const openId = typeof params['cliente'] === 'string' && UUID.test(params['cliente']) ? params['cliente'] : null;
  const tab: Tab = params['tab'] === 'conversacion' ? 'conversacion' : 'datos';

  const supabase = await createClient();
  const [clients, open] = await Promise.all([
    loadClients(supabase, query),
    openId !== null ? loadClient(supabase, openId) : Promise.resolve(null),
  ]);
  const filtered = query.type !== null || query.stage !== null || query.q !== '';

  return (
    <div className="flex min-h-full flex-col">
      <header className="flex items-end justify-between gap-4 border-b border-neutral-200/80 px-5 pt-3">
        <TypeTabs query={query} />
        <p className="hidden pb-3 text-[13px] text-neutral-400 tabular-nums sm:block">
          {clients.length} {clients.length === 1 ? 'cliente' : 'clientes'}
        </p>
      </header>
      <FilterBar query={query} />

      {clients.length === 0 ? (
        <p className="px-5 py-16 text-center text-[14px] text-neutral-400">
          {filtered
            ? 'Ningún cliente coincide.'
            : 'Aún no tienes clientes. Aparecen aquí cuando alguien escribe a tu WhatsApp.'}
        </p>
      ) : (
        <div className="overflow-x-auto">
          <ClientsTable clients={clients} query={query} openId={openId} />
        </div>
      )}

      {open !== null ? (
        <ClientDrawer
          key={open.contact.id}
          contact={open.contact}
          data={toContactData(open.contact.data)}
          lastContact={open.lastContact}
          messages={open.messages}
          closeHref={listHref(query)}
          initialTab={tab}
        />
      ) : null}
    </div>
  );
}
