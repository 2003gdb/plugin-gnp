'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireAgent } from '@/lib/auth';
import { kapsoEnabled } from '@/lib/env';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { ConnectError, startKapsoConnection } from '@/lib/whatsapp/kapso-onboarding';
import { logger } from '@/platform/logger';

const CONNECT_ERROR = 'No pudimos conectar tu WhatsApp. Intenta de nuevo.';

/**
 * Connects the agent's WhatsApp. Used by onboarding step 1 and by settings ("Reconectar").
 * Test mode (no Kapso key) marks the connection as a simulated one; otherwise sends the agent to Kapso.
 */
export async function connectWhatsapp(): Promise<void> {
  const agent = await requireAgent();

  if (kapsoEnabled()) {
    let url: string;
    try {
      url = await startKapsoConnection(agent);
    } catch (error) {
      logger.error('connect_whatsapp_start_failed', { error });
      redirect(
        `/whatsapp/error?error_code=${error instanceof ConnectError ? 'config' : 'kapso_unavailable'}`,
      );
    }
    redirect(url);
  }

  const supabase = await createClient();
  // Connections are read only for agents (RLS); the server writes them, scoped to this agent.
  const { error } = await createAdminClient()
    .from('whatsapp_connections')
    .update({
      provider: 'test',
      status: 'connected',
      phone_number_id: `sim:${agent.id}`,
      display_phone: 'Modo prueba',
      connected_at: new Date().toISOString(),
    })
    .eq('agent_id', agent.id);
  if (error !== null) {
    logger.error('connect_whatsapp_failed', { error });
    throw new Error(CONNECT_ERROR);
  }

  if (agent.onboarding_step === 1) {
    const { error: stepError } = await supabase
      .from('agents')
      .update({ onboarding_step: 2 })
      .eq('id', agent.id);
    if (stepError !== null) {
      logger.error('connect_whatsapp_step_failed', { error: stepError });
      throw new Error(CONNECT_ERROR);
    }
  }

  const done = agent.onboarding_step >= 3;
  revalidatePath(done ? '/ajustes' : '/bienvenida');
  redirect(done ? '/ajustes' : '/bienvenida');
}

/** Ends onboarding and opens the CRM. */
export async function finishOnboarding(): Promise<void> {
  const agent = await requireAgent();
  // Cannot skip connecting WhatsApp.
  if (agent.onboarding_step < 2) redirect('/bienvenida');

  if (agent.onboarding_step < 3) {
    const supabase = await createClient();
    const { error } = await supabase
      .from('agents')
      .update({ onboarding_step: 3 })
      .eq('id', agent.id);
    if (error !== null) {
      logger.error('finish_onboarding_failed', { error });
      throw new Error('No pudimos guardar. Intenta de nuevo.');
    }
  }

  revalidatePath('/clientes');
  redirect('/clientes');
}
