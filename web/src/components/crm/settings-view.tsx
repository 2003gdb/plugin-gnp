import Link from 'next/link';
import type { JSX, ReactNode } from 'react';
import {
  whatsappCrmStatus,
  type StoredWhatsappConnection,
  type WhatsappCrmConnection,
} from '@/lib/whatsapp/crm-status';
import type { WhatsAppTemplate } from '@/lib/whatsapp/message-template';
import type { PortfolioAccount } from '@/types';
import { PortfolioAccounts } from './portfolio-accounts';
import { AgentNameForm } from './settings-forms';
import { WhatsAppTemplateLibrary } from './whatsapp-template-library';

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
  accounts: PortfolioAccount[];
  /** The signed-in account; null in "ver como". */
  currentUserId: string | null;
  whatsappTemplates: WhatsAppTemplate[];
  templateRevision: number;
  viewAs?: string | undefined;
}): JSX.Element {
  const own = props.viewAs === undefined;
  return (
    <div className="mx-auto max-w-2xl space-y-8 px-5 py-8">
      <h1 className="text-[22px] font-semibold">Ajustes</h1>

      <Section title="Cartera de clientes">
        <AgentNameForm name={props.name} readOnly={!own} />
      </Section>

      <PortfolioAccounts
        initialAccounts={props.accounts}
        currentUserId={props.currentUserId}
        canManage={own && props.accounts.some((a) => a.admin && a.id === props.currentUserId)}
      />

      <WhatsAppTemplateLibrary
        initialTemplates={props.whatsappTemplates}
        revision={props.templateRevision}
        readOnly={!own}
      />

      <WhatsAppSettings connection={props.connection} own={own} />
    </div>
  );
}
