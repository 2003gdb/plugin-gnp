import type { JSX, ReactNode } from 'react';
import { connectWhatsapp } from '@/app/actions/whatsapp';
import { AgentNameForm, BotEnabledToggle, PendingButton } from '@/components/crm/settings-forms';
import { ErrorText } from '@/components/ui';
import { requireAgent } from '@/lib/auth';
import { kapsoConfigProblem } from '@/lib/env';
import { createClient } from '@/lib/supabase/server';
import { refreshConnectionHealth } from '@/lib/whatsapp/connection-health';
import { canStartConnection, connectionReasonText } from '@/lib/whatsapp/connection-status';
import { syncKapsoConnection } from '@/lib/whatsapp/kapso-onboarding';
import { logger } from '@/platform/logger';
import type { WhatsappConnection } from '@/types';

type ConnectionView = Pick<
  WhatsappConnection,
  'provider' | 'status' | 'display_phone' | 'status_reason'
> | null;

interface ConnectionText {
  title: string;
  detail?: string;
}

function connectionText(connection: ConnectionView): ConnectionText {
  // A test account looks like a connected agent, so the owner sees what agents see. Its
  // display_phone is a label, not a number, so it shows none.
  if (connection?.provider === 'test') return { title: 'Conectado' };
  if (connection?.status === 'connected') {
    const detail = connectionReasonText(connection.status_reason) ?? connection.display_phone;
    return detail === null ? { title: 'Conectado' } : { title: 'Conectado', detail };
  }
  return {
    title: 'Desconectado',
    detail:
      connectionReasonText(connection?.status_reason) ?? 'Tus clientes no reciben respuestas.',
  };
}

function Section({ title, children }: { title: string; children: ReactNode }): JSX.Element {
  return (
    <section className="space-y-2">
      <h2 className="label-caps px-1 font-medium text-neutral-400">{title}</h2>
      <div className="divide-y divide-neutral-100 rounded-xl border border-neutral-200/80 bg-white">
        {children}
      </div>
    </section>
  );
}

export default async function AjustesPage(): Promise<JSX.Element> {
  const agent = await requireAgent();
  // Bring the stored status up to date before showing it: a connection Kapso finished without us,
  // or a number that dropped (or came back) while a webhook was missed.
  await syncKapsoConnection(agent);
  await refreshConnectionHealth(agent.id);

  const supabase = await createClient();
  const { data: connection, error } = await supabase
    .from('whatsapp_connections')
    .select('provider, status, display_phone, status_reason')
    .eq('agent_id', agent.id)
    .maybeSingle();
  if (error !== null) {
    logger.error('ajustes_connection_failed', { error });
    throw new Error('No se pudo cargar tu conexión de WhatsApp.');
  }
  const status = connectionText(connection);
  const problem = kapsoConfigProblem();

  const connected = connection?.status === 'connected' || connection?.provider === 'test';
  return (
    <div className="mx-auto max-w-xl space-y-8 px-5 py-8">
      <h1 className="text-[22px] font-semibold">Ajustes</h1>

      <Section title="WhatsApp">
        <div className="flex items-center gap-3 px-4 py-3">
          <span
            aria-hidden
            className={`h-2 w-2 shrink-0 rounded-full ${connected ? 'bg-emerald-500' : 'bg-red-500'}`}
          />
          <div className="min-w-0 flex-1">
            <p className="font-medium">{status.title}</p>
            {status.detail !== undefined && status.detail !== '' ? (
              <p className="text-[13px] text-neutral-500">{status.detail}</p>
            ) : null}
          </div>
          {problem === null && canStartConnection(connection?.status) ? (
            <form action={connectWhatsapp}>
              <PendingButton pendingText="Abriendo...">Reconectar</PendingButton>
            </form>
          ) : null}
        </div>
        {problem !== null ? (
          <div className="px-4 py-3">
            <ErrorText>{problem}</ErrorText>
          </div>
        ) : null}
      </Section>

      <Section title="Asistente">
        <BotEnabledToggle enabled={agent.bot_enabled} />
      </Section>

      <Section title="Tu perfil">
        <AgentNameForm name={agent.name} />
      </Section>
    </div>
  );
}
