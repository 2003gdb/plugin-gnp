import type { JSX, ReactNode } from 'react';
import { connectWhatsapp } from '@/app/actions/whatsapp';
import { AgentNameForm, PendingButton } from '@/components/crm/settings-forms';
import { GnpSettingsForm } from '@/components/crm/gnp-settings-form';
import { LiveEngineSettings } from '@/components/crm/live-engine-settings';
import { readAssistantSettings } from '@/lib/engine-portal/controls';
import { enginePortalSession } from '@/lib/engine-portal/server';
import { mayRoleSend } from '@insurance-agent-platform/contracts';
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
  if (connection?.provider === 'test')
    return { title: 'Modo prueba', detail: 'Los mensajes no salen a WhatsApp.' };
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

async function EngineSettings(): Promise<JSX.Element> {
  const session = await enginePortalSession();
  const settings = session.ok
    ? await readAssistantSettings(session.value.client, session.value.tenantId)
    : session;
  return (
    <div className="px-4 py-3">
      <LiveEngineSettings
        initial={settings}
        canControl={
          session.ok &&
          session.value.actionsConfigured &&
          mayRoleSend(session.value.role, 'set_assistant_enabled')
        }
      />
    </div>
  );
}

function ConnectionDetail({ text }: { text: string | undefined }): JSX.Element | null {
  if (text === undefined || text === '') return null;
  return <p className="text-[13px] text-neutral-500">{text}</p>;
}

function WhatsAppSettings({ connection }: { connection: ConnectionView }): JSX.Element {
  const status = connectionText(connection);
  const problem = kapsoConfigProblem();
  const connected = connection?.status === 'connected' || connection?.provider === 'test';
  return (
    <Section title="WhatsApp">
      <div className="flex items-center gap-3 px-4 py-3">
        <span
          aria-hidden
          className={`h-2 w-2 shrink-0 rounded-full ${connected ? 'bg-emerald-500' : 'bg-red-500'}`}
        />
        <div className="min-w-0 flex-1">
          <p className="font-medium">{status.title}</p>
          <ConnectionDetail text={status.detail} />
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
  const { data: gnp } = await supabase
    .from('agent_gnp_settings')
    .select('*')
    .eq('agent_id', agent.id)
    .maybeSingle();
  const num = (n: number | null | undefined): string =>
    n === null || n === undefined ? '' : String(n);
  return (
    <div className="mx-auto max-w-xl space-y-8 px-5 py-8">
      <h1 className="text-[22px] font-semibold">Ajustes</h1>

      <WhatsAppSettings connection={connection} />

      <Section title="Asistente">
        <EngineSettings />
      </Section>

      <Section title="Datos para GNP">
        <GnpSettingsForm
          initial={{
            business_name: gnp?.business_name ?? '',
            payment_channel: gnp?.payment_channel ?? 'Intermediario',
            discounts: (gnp?.discounts ?? []).join(', '),
            special_authorization: gnp?.special_authorization ?? false,
            agent_cua: gnp?.agent_cua ?? '',
            agent_contract: gnp?.agent_contract ?? '',
            agent_folio: gnp?.agent_folio ?? '',
            agent_da: gnp?.agent_da ?? '',
            distribution_pct: num(gnp?.distribution_pct),
            commission_cession_pct: num(gnp?.commission_cession_pct),
          }}
        />
      </Section>

      <Section title="Tu perfil">
        <AgentNameForm name={agent.name} />
      </Section>
    </div>
  );
}
