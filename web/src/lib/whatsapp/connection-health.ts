// Keeps whatsapp_connections.status true to life: Kapso disconnect events and a live check from Ajustes.
import "server-only";
import { kapsoEnabled } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Database } from "@/types/database";
import type { ConnectionChange } from "./connection-status";
import { getNumberConnection } from "./kapso-api";

type ConnectionUpdate = Database["public"]["Tables"]["whatsapp_connections"]["Update"];

/** Saves a status change for the numbers in it. Only Kapso numbers; test mode is never touched. */
export async function applyConnectionChange(change: ConnectionChange): Promise<void> {
  const patch: ConnectionUpdate =
    change.status === "disconnected"
      ? { status: "disconnected", status_reason: change.reason, disconnected_at: new Date().toISOString() }
      : change.status === "connected"
        ? { status: "connected", status_reason: null, disconnected_at: null }
        : { status_reason: change.reason };
  const { error } = await createAdminClient()
    .from("whatsapp_connections")
    .update(patch)
    .in("phone_number_id", change.phoneNumberIds)
    .eq("provider", "kapso");
  if (error) throw new Error(`applyConnectionChange: ${error.message}`);
}

/**
 * Asks Kapso how the agent's number really is and fixes our status if it drifted (a missed webhook).
 * UNKNOWN or any error leaves the status alone. Kapso caches the answer for 3 minutes.
 */
export async function refreshConnectionHealth(agentId: string): Promise<void> {
  if (!kapsoEnabled()) return;
  try {
    const { data: conn, error } = await createAdminClient()
      .from("whatsapp_connections")
      .select("provider, status, phone_number_id")
      .eq("agent_id", agentId)
      .single();
    if (error) throw new Error(error.message);
    if (conn.provider !== "kapso" || !conn.phone_number_id || conn.status === "pending") return;

    const live = await getNumberConnection(conn.phone_number_id);
    if (live === "DISCONNECTED" && conn.status === "connected") {
      await applyConnectionChange({ phoneNumberIds: [conn.phone_number_id], status: "disconnected", reason: "health_check" });
    } else if (live === "CONNECTED" && conn.status === "disconnected") {
      await applyConnectionChange({ phoneNumberIds: [conn.phone_number_id], status: "connected", reason: null });
    }
  } catch (error) {
    console.error("refreshConnectionHealth", error);
  }
}
