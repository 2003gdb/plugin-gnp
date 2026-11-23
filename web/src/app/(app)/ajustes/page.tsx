import Link from 'next/link';
import type { JSX } from 'react';
import { connectWhatsapp } from '@/app/actions/whatsapp';
import { CopyLink } from '@/components/crm/copy-link';
import { AgentNameForm, BotEnabledToggle, PendingButton } from '@/components/crm/settings-forms';
import { Card, ErrorText, LinkButton } from '@/components/ui';
import { requireAgent } from '@/lib/auth';
import { appUrl, kapsoConfigProblem } from '@/lib/env';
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

const HELP_LINKS = [
  { href: '/whatsapp/guia', text: '¿Qué pongo en Facebook?' },
  { href: '/whatsapp/ayuda', text: '¿Facebook no aceptó tu número?' },
] as const;

function WhatsappHelpLinks(): JSX.Element {
  return (
    <ul className="space-y-1">
      {HELP_LINKS.map((link) => (
        <li key={link.href}>
          <Link
            href={link.href}
            className="inline-block text-sm text-neutral-600 underline hover:text-neutral-900"
          >
            {link.text}
          </Link>
        </li>
      ))}
    </ul>
  );
}

function PageCard({ url }: { url: string }): JSX.Element {
  return (
    <Card className="space-y-3">
      <h2 className="text-sm font-medium text-neutral-500">Tu página web</h2>
      <CopyLink url={url} />
      <LinkButton href={url} target="_blank" rel="noreferrer" variant="secondary">
        Ver mi página
      </LinkButton>
    </Card>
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

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <h1 className="text-2xl font-semibold">Ajustes</h1>

      <Card className="space-y-3">
        <h2 className="text-sm font-medium text-neutral-500">WhatsApp</h2>
        <p className="text-base font-medium">{status.title}</p>
        {status.detail !== undefined && status.detail !== '' ? (
          <p className="text-sm text-neutral-600">{status.detail}</p>
        ) : null}
        {problem !== null ? (
          <ErrorText>{problem}</ErrorText>
        ) : canStartConnection(connection?.status) ? (
          <form action={connectWhatsapp}>
            <PendingButton pendingText="Abriendo...">Reconectar</PendingButton>
          </form>
        ) : null}
        <WhatsappHelpLinks />
      </Card>

      {agent.slug === null ? null : <PageCard url={`${appUrl()}/agente/${agent.slug}`} />}

      <Card className="space-y-3">
        <h2 className="text-sm font-medium text-neutral-500">Asistente</h2>
        <BotEnabledToggle enabled={agent.bot_enabled} />
      </Card>

      <Card className="space-y-3">
        <h2 className="text-sm font-medium text-neutral-500">Tu perfil</h2>
        <AgentNameForm name={agent.name} />
      </Card>
    </div>
  );
}
