// Connects an agent's WhatsApp through Kapso's hosted setup link.
// start: create Kapso customer + setup link -> agent goes to Kapso, logs in with Facebook, enters the SMS code.
// complete: Kapso redirects back to /whatsapp/listo; we confirm the number with the Kapso API
//           (query params can be forged), save it, and subscribe our webhook to it.
// sync: if the agent never came back (closed tab, session expired), finish from the number Kapso already has.
import 'server-only';
import { appUrl, kapsoConfigProblem, kapsoEnabled, kapsoWebhookSecret } from '@/lib/env';
import { createAdminClient } from '@/lib/supabase/admin';
import { logger } from '@/platform/logger';
import type { Agent } from '@/types';
import { toE164 } from './connection-status';
import {
  createCustomer,
  createSetupLink,
  ensureNumberWebhook,
  ensureProjectWebhook,
  KapsoError,
  listCustomerNumbers,
} from './kapso-api';

type Db = ReturnType<typeof createAdminClient>;

/** A connection problem the agent can read. Anything else is shown as a generic failure. */
export class ConnectError extends Error {}

function assertKapsoConfigured(): void {
  const problem = kapsoConfigProblem();
  if (problem !== null) throw new ConnectError(problem);
}

/** Returns the Kapso URL to send the agent to. */
export async function startKapsoConnection(agent: Agent): Promise<string> {
  assertKapsoConfigured();

  const db = createAdminClient();
  const { data: conn, error } = await db
    .from('whatsapp_connections')
    .select('kapso_customer_id, status, display_phone')
    .eq('agent_id', agent.id)
    .single();
  if (error !== null) throw new Error(`startKapsoConnection: ${error.message}`);

  await subscribeProjectWebhook();
  const saved = conn.kapso_customer_id;
  const customerId = saved !== null && saved !== '' ? saved : await createKapsoCustomer(db, agent);
  // A number that dropped is reconnected in place: Meta only offers that number.
  const reconnect = conn.status === 'disconnected' ? toE164(conn.display_phone) : null;
  return setupLinkUrl(customerId, reconnect);
}

/** Disconnect / reconnect events for every number. Not fatal: the Ajustes health check covers a missing one. */
async function subscribeProjectWebhook(): Promise<void> {
  try {
    await ensureProjectWebhook(`${appUrl()}/api/kapso/project-webhook`, kapsoWebhookSecret() ?? '');
  } catch (webhookError) {
    logger.error('kapso_project_webhook_failed', { error: webhookError });
  }
}

async function createKapsoCustomer(db: Db, agent: Agent): Promise<string> {
  const customer = await createCustomer(agent.name !== '' ? agent.name : agent.email, agent.id);
  const { error: saveError } = await db
    .from('whatsapp_connections')
    .update({ kapso_customer_id: customer.id, provider: 'kapso' })
    .eq('agent_id', agent.id);
  if (saveError !== null) throw new Error(`startKapsoConnection save: ${saveError.message}`);
  return customer.id;
}

/**
 * Kapso answers 422 to a reconnect link when its config for the number is gone; then a normal link connects it
 * again from scratch.
 */
async function setupLinkUrl(customerId: string, reconnect: string | null): Promise<string> {
  const setup = {
    // A number used only by the assistant (owner's decision, 2026-11-17). Kapso recommends it over
    // coexistence for production, and it needs no WhatsApp Business app on the agent's phone.
    allowed_connection_types: ['dedicated'],
    // Kapso gives the agent a US number that arrives already verified: no SIM and no SMS code. The only
    // real connection so far (2026-11-18) used one.
    provision_phone_number: true,
    phone_number_country_isos: ['US'],
    language: 'es',
    // The agent pays Meta with their own payment method (ADR 0009). Fixed per number: partner_managed
    // would tie the number to Kapso's credit line, and leaving Kapso would then need a new WABA.
    meta_billing_mode: 'customer_managed',
    success_redirect_url: `${appUrl()}/whatsapp/listo`,
    failure_redirect_url: `${appUrl()}/whatsapp/error`,
  };
  if (reconnect !== null) {
    try {
      return (await createSetupLink(customerId, { ...setup, reconnect_phone_number: reconnect }))
        .url;
    } catch (linkError) {
      if (!(linkError instanceof KapsoError && linkError.status === 422)) throw linkError;
      logger.warn('kapso_reconnect_link_refused', { detail: linkError.detail });
    }
  }
  return (await createSetupLink(customerId, setup)).url;
}

/** Confirms the number Kapso connected for this agent, saves it and subscribes our webhook. Returns the display phone. */
export async function completeKapsoConnection(
  agent: Agent,
  phoneNumberId: string,
): Promise<string> {
  assertKapsoConfigured();

  const db = createAdminClient();
  const { data: conn, error } = await db
    .from('whatsapp_connections')
    .select('kapso_customer_id')
    .eq('agent_id', agent.id)
    .single();
  if (error !== null) throw new Error(`completeKapsoConnection: ${error.message}`);
  if (conn.kapso_customer_id === null || conn.kapso_customer_id === '')
    throw new ConnectError('Primero inicia la conexión desde el portal.');

  // Only accept a number that Kapso says belongs to this agent's customer.
  const numbers = await listCustomerNumbers(conn.kapso_customer_id);
  const number = numbers.find((n) => n.phone_number_id === phoneNumberId);
  if (number === undefined)
    throw new ConnectError('No encontramos ese número en tu cuenta. Intenta conectar de nuevo.');

  await assertNumberIsFree(db, agent.id, phoneNumberId);
  await ensureNumberWebhook(
    phoneNumberId,
    `${appUrl()}/api/kapso/webhook`,
    kapsoWebhookSecret() ?? '',
  );

  const display = number.display_phone_number ?? phoneNumberId;
  await saveConnection(db, agent, { phoneNumberId, display });
  return display;
}

/** phone_number_id is unique: one number routes to one agent. */
async function assertNumberIsFree(db: Db, agentId: string, phoneNumberId: string): Promise<void> {
  const { data: owner, error: ownerError } = await db
    .from('whatsapp_connections')
    .select('agent_id')
    .eq('phone_number_id', phoneNumberId)
    .neq('agent_id', agentId)
    .maybeSingle();
  if (ownerError !== null) throw new Error(`completeKapsoConnection owner: ${ownerError.message}`);
  if (owner !== null)
    throw new ConnectError(
      'Este número ya está conectado a otra cuenta del portal. Escríbenos si es tuyo.',
    );
}

async function saveConnection(
  db: Db,
  agent: Agent,
  number: { phoneNumberId: string; display: string },
): Promise<void> {
  const { error: saveError } = await db
    .from('whatsapp_connections')
    .update({
      provider: 'kapso',
      status: 'connected',
      phone_number_id: number.phoneNumberId,
      display_phone: number.display,
      connected_at: new Date().toISOString(),
      status_reason: null,
      disconnected_at: null,
    })
    .eq('agent_id', agent.id);
  if (saveError !== null) throw new Error(`completeKapsoConnection save: ${saveError.message}`);
  await leaveConnectStep(db, agent);
}

/** Onboarding moves on to "Pruébalo" once the agent has a number. */
async function leaveConnectStep(db: Db, agent: Agent): Promise<void> {
  if (agent.onboarding_step !== 1) return;
  const { error } = await db.from('agents').update({ onboarding_step: 2 }).eq('id', agent.id);
  if (error !== null) throw new Error(`leaveConnectStep: ${error.message}`);
}

/**
 * Finishes a first connection the portal never heard about: the agent completed Kapso's page but did not
 * come back (tab closed, phone browser, session expired). Only for numbers never connected here; a number
 * that dropped later is handled by the health check, not re-saved as connected.
 * Also moves on an agent still in onboarding whose number is already connected, because we connected it
 * for them: they never see the connect step. Returns true when it changed something.
 */
export async function syncKapsoConnection(agent: Agent): Promise<boolean> {
  if (!kapsoEnabled() || kapsoConfigProblem() !== null) return false;
  try {
    const db = createAdminClient();
    const { data: conn, error } = await db
      .from('whatsapp_connections')
      .select('kapso_customer_id, status')
      .eq('agent_id', agent.id)
      .single();
    if (error !== null) throw new Error(error.message);
    if (conn.status === 'connected') {
      if (agent.onboarding_step !== 1) return false;
      await leaveConnectStep(db, agent);
      return true;
    }
    const customerId = conn.kapso_customer_id;
    if (customerId === null || customerId === '' || conn.status !== 'pending') return false;

    const [number] = await listCustomerNumbers(customerId);
    if (number === undefined) return false;
    await completeKapsoConnection(agent, number.phone_number_id);
    return true;
  } catch (error) {
    logger.error('kapso_sync_connection_failed', { agentId: agent.id, error });
    return false;
  }
}
