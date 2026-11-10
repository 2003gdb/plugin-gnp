import "server-only";
import type { Agent } from "@/types";

/**
 * Starts the Kapso hosted WhatsApp onboarding for an agent and returns the URL to send them to.
 *
 * TODO: real implementation (steps from Kapso docs):
 * 1. Create a Kapso customer for the agent (reuse whatsapp_connections.kapso_customer_id if already set).
 * 2. POST https://api.kapso.ai/platform/v1/customers/{customer_id}/setup_links
 *    headers: { "X-API-Key": KAPSO_API_KEY, "Content-Type": "application/json" }
 *    body: {
 *      setup_link: {
 *        allowed_connection_types: ["coexistence"],
 *        language: "es",
 *        success_redirect_url: appUrl() + "/whatsapp/listo",
 *        failure_redirect_url: appUrl() + "/whatsapp/error",
 *      },
 *    }
 * 3. Store kapso_customer_id on the agent's whatsapp_connections row.
 * 4. Return data.url from the response.
 */
export async function startKapsoConnection(agent: Agent): Promise<string> {
  console.error("startKapsoConnection: not implemented yet, agent", agent.id);
  throw new Error("Kapso aún no está conectado");
}
