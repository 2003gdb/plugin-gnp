import type { JSX } from 'react';
import { SettingsView } from '@/components/crm/settings-view';
import { requireAgent } from '@/lib/auth';
import { gnpFormValues } from '@/lib/crm/gnp-settings';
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
    .select('provider, status, display_phone, status_reason')
    .eq('agent_id', agent.id)
    .maybeSingle();
  if (error !== null) {
    logger.error('ajustes_connection_failed', { error });
    throw new Error('No se pudo cargar tu conexión de WhatsApp.');
  }
  const { data: gnp, error: gnpError } = await supabase
    .from('agent_gnp_settings')
    .select('*')
    .eq('agent_id', agent.id)
    .maybeSingle();
  // A failed read must not show the defaults: saving them would overwrite the stored values.
  if (gnpError !== null) {
    logger.error('ajustes_gnp_settings_failed', { error: gnpError });
    throw new Error('No se pudieron cargar tus datos para GNP.');
  }
  return <SettingsView connection={connection} gnp={gnpFormValues(gnp)} name={agent.name} />;
}
