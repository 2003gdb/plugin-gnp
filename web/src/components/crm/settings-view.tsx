import type { JSX, ReactNode } from 'react';
import { connectWhatsapp } from '@/app/actions/whatsapp';
import type { GnpSettingsInput } from '@/app/(app)/clientes/portfolio-actions';
import { ErrorText } from '@/components/ui';
import { portalSessionFor } from '@/lib/admin/view-as-portal';
import { readAssistantSettings } from '@/lib/engine-portal/controls';
import { kapsoConfigProblem } from '@/lib/env';
import { canStartConnection, connectionReasonText } from '@/lib/whatsapp/connection-status';
import { mayRoleSend } from '@insurance-agent-platform/contracts';
import type { WhatsappConnection } from '@/types';
import { GnpSettingsForm } from './gnp-settings-form';
import { LiveEngineSettings } from './live-engine-settings';
import { AgentNameForm, PendingButton } from './settings-forms';

// Ajustes: WhatsApp, the assistant, "Datos para GNP" and the agent's name. The agent's own page and an
// admin's "ver como" (viewAs) render exactly this; in "ver como" the agent's WhatsApp, assistant and name
// are read only and only the GNP data can be saved (recorded with the admin as author).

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

async function EngineSettings({ viewAs }: { viewAs: string | undefined }): Promise<JSX.Element> {
  const session = await portalSessionFor(viewAs);
  const settings = session.ok
    ? await readAssistantSettings(session.value.client, session.value.tenantId)
    : session;
  return (
    <div className="px-4 py-3">
      <LiveEngineSettings
        initial={settings}
        viewAs={viewAs}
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

function WhatsAppSettings({
  connection,
  canReconnect,
}: {
  connection: ConnectionView;
  canReconnect: boolean;
}): JSX.Element {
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
        {canReconnect && problem === null && canStartConnection(connection?.status) ? (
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

export function SettingsView(props: {
  connection: ConnectionView;
  gnp: GnpSettingsInput;
  name: string;
  viewAs?: string | undefined;
}): JSX.Element {
  const own = props.viewAs === undefined;
  return (
    <div className="mx-auto max-w-xl space-y-8 px-5 py-8">
      <h1 className="text-[22px] font-semibold">Ajustes</h1>

      <WhatsAppSettings connection={props.connection} canReconnect={own} />

      <Section title="Asistente">
        <EngineSettings viewAs={props.viewAs} />
      </Section>

      <Section title="Datos para GNP">
        <GnpSettingsForm initial={props.gnp} agentId={props.viewAs} />
      </Section>

      <Section title="Tu perfil">
        <AgentNameForm name={props.name} readOnly={!own} />
      </Section>
    </div>
  );
}
