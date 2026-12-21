import { readWhatsAppTemplates } from '@/lib/whatsapp/message-template';
import type { JSX } from 'react';
import { SettingsView } from '@/components/crm/settings-view';
import { requireAgent } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { refreshConnectionHealth } from '@/lib/whatsapp/connection-health';
import { syncKapsoConnection } from '@/lib/whatsapp/kapso-onboarding';
import { logger } from '@/platform/logger';

export default async function AjustesPage(): Promise<JSX.Element> {
  const agent = await requireAgent();
  // Bring the stored status up to date before showing it: a connection Kapso finished without us,
  // or a number that dropped (or came back) while a webhook was missed.
  await syncKapsoConnection(agent);
  await refreshConnectionHealth(agent.id);

  const supabase = await createClient();
  const { data: connection, error } = await supabase
    .from('whatsapp_connections')
    .select('provider, status, display_phone, phone_number_id')
    .eq('agent_id', agent.id)
    .maybeSingle();
  if (error !== null) {
    logger.error('ajustes_connection_failed', { error });
    throw new Error('No se pudo cargar tu conexión de WhatsApp.');
  }
  return (
    <SettingsView
      connection={connection}
      name={agent.name}
      email={agent.email}
      whatsappTemplates={readWhatsAppTemplates(agent.whatsapp_message_templates)}
      templateRevision={agent.whatsapp_templates_revision}
    />
  );
}
