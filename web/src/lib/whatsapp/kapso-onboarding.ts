// Connects an agent's WhatsApp through Kapso's hosted setup link.
// start: create Kapso customer + setup link -> agent goes to Kapso, logs in with Facebook, scans QR.
// complete: Kapso redirects back to /whatsapp/listo; we confirm the number with the Kapso API
//           (query params can be forged), save it, and subscribe our webhook to it.
import "server-only";
import { appUrl } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Agent } from "@/types";
import { createCustomer, createNumberWebhook, createSetupLink, listCustomerNumbers } from "./kapso-api";

/** Returns the Kapso URL to send the agent to. */
export async function startKapsoConnection(agent: Agent): Promise<string> {
  const db = createAdminClient();
  const { data: conn, error } = await db
    .from("whatsapp_connections")
    .select("kapso_customer_id")
    .eq("agent_id", agent.id)
    .single();
  if (error) throw new Error(`startKapsoConnection: ${error.message}`);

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

  const link = await createSetupLink(customerId, {
    allowed_connection_types: ["coexistence"], // agent keeps using the WhatsApp Business app
    language: "es",
    meta_billing_mode: "partner_managed", // Kapso pays Meta from project credits; agent adds no card. Cannot change later.
    success_redirect_url: `${appUrl()}/whatsapp/listo`,
    failure_redirect_url: `${appUrl()}/whatsapp/error`,
  });
  return link.url;
}

/** Confirms the number Kapso connected for this agent, saves it and subscribes our webhook. Returns the display phone. */
export async function completeKapsoConnection(agent: Agent, phoneNumberId: string): Promise<string> {
  const db = createAdminClient();
  const { data: conn, error } = await db
    .from("whatsapp_connections")
    .select("kapso_customer_id")
    .eq("agent_id", agent.id)
    .single();
  if (error) throw new Error(`completeKapsoConnection: ${error.message}`);
  if (!conn.kapso_customer_id) throw new Error("Primero inicia la conexión desde el portal");

  // Only accept a number that Kapso says belongs to this agent's customer.
  const numbers = await listCustomerNumbers(conn.kapso_customer_id);
  const number = numbers.find((n) => n.phone_number_id === phoneNumberId);
  if (!number) throw new Error("No encontramos ese número en tu cuenta");

  const secret = process.env.KAPSO_WEBHOOK_SECRET;
  if (!secret) throw new Error("Falta KAPSO_WEBHOOK_SECRET");
  await createNumberWebhook(phoneNumberId, `${appUrl()}/api/kapso/webhook`, secret);

  const display = number.display_phone_number ?? phoneNumberId;
  const { error: saveError } = await db
    .from("whatsapp_connections")
    .update({
      provider: "kapso",
      status: "connected",
      phone_number_id: phoneNumberId,
      display_phone: display,
      connected_at: new Date().toISOString(),
    })
    .eq("agent_id", agent.id);
  if (saveError) throw new Error(`completeKapsoConnection save: ${saveError.message}`);

  if (agent.onboarding_step === 1) {
    const { error: stepError } = await db.from("agents").update({ onboarding_step: 2 }).eq("id", agent.id);
    if (stepError) throw new Error(`completeKapsoConnection step: ${stepError.message}`);
  }
  return display;
}
