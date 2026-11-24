import type { JSX } from 'react';
import { ClientFiltersNav, ClientsTable } from '@/components/crm/clients-table';
import { createClient } from '@/lib/supabase/server';
import { logger } from '@/platform/logger';
import { CLIENT_TYPES, STAGES } from '@/types';
import type { ClientType, Stage } from '@/types';

function parseStage(value: string | string[] | undefined): Stage | null {
  return STAGES.find((s) => s.value === value)?.value ?? null;
}

function parseType(value: string | string[] | undefined): ClientType | null {
  return CLIENT_TYPES.find((t) => t.value === value)?.value ?? null;
}

export default async function ClientesPage({
  searchParams,
}: PageProps<'/clientes'>): Promise<JSX.Element> {
  const params = await searchParams;
  const filters = { stage: parseStage(params['etapa']), type: parseType(params['tipo']) };
  const supabase = await createClient();
  // last_sent_message: newest message we sent, by the bot or the agent (one per contact).
  let query = supabase
    .from('contacts')
    .select(
      'id, name, wa_id, stage, client_type, lines, next_contact_on, policy_number, policy_start_on, coverage, bot_paused, last_message_at, created_at, last_sent_message:messages(created_at)',
    )
    .in('messages.sender', ['bot', 'agent'])
    .order('created_at', { referencedTable: 'messages', ascending: false })
    .limit(1, { referencedTable: 'messages' })
    .order('last_message_at', { ascending: false, nullsFirst: false })
    .order('created_at', { ascending: false });
  if (filters.stage !== null) query = query.eq('stage', filters.stage);
  if (filters.type !== null) query = query.eq('client_type', filters.type);
  const { data: clients, error } = await query;
  if (error !== null) {
    logger.error('clientes_list_failed', { error });
    throw new Error('No se pudieron cargar tus clientes.');
  }
  const filtered = filters.stage !== null || filters.type !== null;

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-semibold">Clientes</h1>

      <div className="flex flex-col gap-5 md:flex-row md:items-start">
        <ClientFiltersNav filters={filters} />

        <div className="min-w-0 flex-1">
          {clients.length === 0 ? (
            <p className="py-10 text-center text-neutral-500">
              {filtered
                ? 'No hay clientes con estos filtros.'
                : 'Aún no tienes clientes. Cuando alguien escriba a tu WhatsApp aparecerá aquí.'}
            </p>
          ) : (
            <ClientsTable clients={clients} />
          )}
        </div>
      </div>
    </div>
  );
}
