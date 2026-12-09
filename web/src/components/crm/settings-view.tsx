import Link from 'next/link';
import type { JSX, ReactNode } from 'react';
import { portalSessionFor } from '@/lib/admin/view-as-portal';
import { readAssistantSettings } from '@/lib/engine-portal/controls';
import {
  hasConfiguredWhatsapp,
  whatsappCrmStatus,
  type StoredWhatsappConnection,
  type WhatsappCrmConnection,
} from '@/lib/whatsapp/crm-status';
import { mayRoleSend } from '@insurance-agent-platform/contracts';
import { LiveEngineSettings } from './live-engine-settings';
import { AgentNameForm } from './settings-forms';

// Shared settings for the agent and the read-only admin view.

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

function ConnectionDetail({ text }: { text: string | null }): JSX.Element | null {
  if (text === null || text === '') return null;
  return <p className="text-[13px] text-neutral-500">{text}</p>;
}

function WhatsAppSettings({
  connection,
  own,
}: {
  connection: WhatsappCrmConnection;
  own: boolean;
}): JSX.Element {
  const status = whatsappCrmStatus(connection);
  const dotClass = status.tone === 'green' ? 'bg-emerald-500' : 'bg-neutral-400';
  return (
    <Section title="WhatsApp">
      <div className="flex items-center gap-3 px-4 py-3">
        <span aria-hidden className={`h-2 w-2 shrink-0 rounded-full ${dotClass}`} />
        <div className="min-w-0 flex-1">
          <p className="font-medium">{status.label}</p>
          <ConnectionDetail text={status.detail} />
        </div>
        {own ? (
          <Link href="/bienvenida?paso=whatsapp" className="text-sm font-medium underline">
            {status.kind === 'not_connected' ? 'Conectar WhatsApp' : 'Revisar asistente'}
          </Link>
        ) : null}
      </div>
    </Section>
  );
}

export function SettingsView(props: {
  connection: StoredWhatsappConnection;
  name: string;
  viewAs?: string | undefined;
}): JSX.Element {
  const own = props.viewAs === undefined;
  return (
    <div className="mx-auto max-w-xl space-y-8 px-5 py-8">
      <h1 className="text-[22px] font-semibold">Ajustes</h1>

      <WhatsAppSettings connection={props.connection} own={own} />

      {hasConfiguredWhatsapp(props.connection) ? (
        <Section title="Asistente">
          <EngineSettings viewAs={props.viewAs} />
        </Section>
      ) : null}

      <Section title="Tu perfil">
        <AgentNameForm name={props.name} readOnly={!own} />
      </Section>
    </div>
  );
}
