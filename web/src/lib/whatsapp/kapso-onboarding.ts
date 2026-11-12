// Connects an agent's WhatsApp through Kapso's hosted setup link.
// start: create Kapso customer + setup link -> agent goes to Kapso, logs in with Facebook, scans QR.
// complete: Kapso redirects back to /whatsapp/listo; we confirm the number with the Kapso API
//           (query params can be forged), save it, and subscribe our webhook to it.
// sync: if the agent never came back (closed tab, session expired), finish from the number Kapso already has.
import "server-only";
import { appUrl, kapsoConfigProblem, kapsoEnabled } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Agent } from "@/types";
import { toE164 } from "./connection-status";
import {
  createCustomer,
  createSetupLink,
  ensureNumberWebhook,
  ensureProjectWebhook,
  KapsoError,
  listCustomerNumbers,
} from "./kapso-api";

/** A connection problem the agent can read. Anything else is shown as a generic failure. */
export class ConnectError extends Error {}

/** Returns the Kapso URL to send the agent to. */
export async function startKapsoConnection(agent: Agent): Promise<string> {
  const problem = kapsoConfigProblem();
  if (problem) throw new ConnectError(problem);

  const db = createAdminClient();
  const { data: conn, error } = await db
    .from("whatsapp_connections")
    .select("kapso_customer_id, status, display_phone")
    .eq("agent_id", agent.id)
    .single();
  if (error) throw new Error(`startKapsoConnection: ${error.message}`);

  // Disconnect / reconnect events for every number. Not fatal: the Ajustes health check covers a missing one.
  try {
    await ensureProjectWebhook(`${appUrl()}/api/kapso/project-webhook`, process.env.KAPSO_WEBHOOK_SECRET ?? "");
  } catch (webhookError) {
    console.error("startKapsoConnection project webhook", webhookError);
  }

  let customerId = conn.kapso_customer_id;
  if (!customerId) {
    const customer = await createCustomer(agent.name || agent.email, agent.id);
    customerId = customer.id;
    const { error: saveError } = await db
      .from("whatsapp_connections")
      .update({ kapso_customer_id: customerId, provider: "kapso" })
      .eq("agent_id", agent.id);
    if (saveError) throw new Error(`startKapsoConnection save: ${saveError.message}`);
  }

  const setup = {
    allowed_connection_types: ["coexistence"], // agent keeps using the WhatsApp Business app
    language: "es",
    // The agent pays Meta with their own payment method (Erick's ADR 0009). Fixed per number: partner_managed
    // would tie the number to Kapso's credit line, and leaving Kapso would then need a new WABA.
    meta_billing_mode: "customer_managed",
    success_redirect_url: `${appUrl()}/whatsapp/listo`,
    failure_redirect_url: `${appUrl()}/whatsapp/error`,
  };
  // A number that dropped is reconnected in place: Meta only offers that number. Kapso answers 422 when its
  // config for the number is gone; then a normal link connects it again from scratch.
  const reconnect = conn.status === "disconnected" ? toE164(conn.display_phone) : null;
  if (reconnect) {
    try {
      return (await createSetupLink(customerId, { ...setup, reconnect_phone_number: reconnect })).url;
    } catch (linkError) {
      if (!(linkError instanceof KapsoError && linkError.status === 422)) throw linkError;
      console.warn("startKapsoConnection: reconnect link refused, using a new link", linkError.detail);
    }
  }
  return (await createSetupLink(customerId, setup)).url;
}

/** Confirms the number Kapso connected for this agent, saves it and subscribes our webhook. Returns the display phone. */
export async function completeKapsoConnection(agent: Agent, phoneNumberId: string): Promise<string> {
  const problem = kapsoConfigProblem();
  if (problem) throw new ConnectError(problem);

  const db = createAdminClient();
  const { data: conn, error } = await db
    .from("whatsapp_connections")
    .select("kapso_customer_id")
    .eq("agent_id", agent.id)
    .single();
  if (error) throw new Error(`completeKapsoConnection: ${error.message}`);
  if (!conn.kapso_customer_id) throw new ConnectError("Primero inicia la conexión desde el portal.");

  // Only accept a number that Kapso says belongs to this agent's customer.
  const numbers = await listCustomerNumbers(conn.kapso_customer_id);
  const number = numbers.find((n) => n.phone_number_id === phoneNumberId);
  if (!number) throw new ConnectError("No encontramos ese número en tu cuenta. Intenta conectar de nuevo.");

  // phone_number_id is unique: one number routes to one agent.
  const { data: owner, error: ownerError } = await db
    .from("whatsapp_connections")
    .select("agent_id")
    .eq("phone_number_id", phoneNumberId)
    .neq("agent_id", agent.id)
    .maybeSingle();
  if (ownerError) throw new Error(`completeKapsoConnection owner: ${ownerError.message}`);
  if (owner) throw new ConnectError("Este número ya está conectado a otra cuenta del portal. Escríbenos si es tuyo.");

  await ensureNumberWebhook(phoneNumberId, `${appUrl()}/api/kapso/webhook`, process.env.KAPSO_WEBHOOK_SECRET ?? "");

  const display = number.display_phone_number ?? phoneNumberId;
  const { error: saveError } = await db
    .from("whatsapp_connections")
    .update({
      provider: "kapso",
      status: "connected",
      phone_number_id: phoneNumberId,
      display_phone: display,
      connected_at: new Date().toISOString(),
      status_reason: null,
      disconnected_at: null,
    })
    .eq("agent_id", agent.id);
  if (saveError) throw new Error(`completeKapsoConnection save: ${saveError.message}`);

  if (agent.onboarding_step === 1) {
    const { error: stepError } = await db.from("agents").update({ onboarding_step: 2 }).eq("id", agent.id);
    if (stepError) throw new Error(`completeKapsoConnection step: ${stepError.message}`);
  }
  return display;
}

/**
 * Finishes a first connection the portal never heard about: the agent completed Kapso's page but did not
 * come back (tab closed, phone browser, session expired). Only for numbers never connected here; a number
 * that dropped later is handled by the health check, not re-saved as connected. Returns true when it finished one.
 */
export async function syncKapsoConnection(agent: Agent): Promise<boolean> {
  if (!kapsoEnabled() || kapsoConfigProblem()) return false;
  try {
    const { data: conn, error } = await createAdminClient()
      .from("whatsapp_connections")
      .select("kapso_customer_id, status")
      .eq("agent_id", agent.id)
      .single();
    if (error) throw new Error(error.message);
    if (!conn.kapso_customer_id || conn.status !== "pending") return false;

    const [number] = await listCustomerNumbers(conn.kapso_customer_id);
    if (!number) return false;
    await completeKapsoConnection(agent, number.phone_number_id);
    return true;
  } catch (error) {
    console.error("syncKapsoConnection", error);
    return false;
  }
}
