import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Agent } from "@/types";

/** Signed in agent row, or null. Cached per request. */
export const getCurrentAgent = cache(async (): Promise<Agent | null> => {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims.sub;
  if (!userId) return null;
  const { data, error } = await supabase.from("agents").select("*").eq("id", userId).single();
  if (error) {
    console.error("getCurrentAgent", error);
    return null;
  }
  return data;
});

/** Same as getCurrentAgent but sends signed out visitors to /entrar. */
export async function requireAgent(): Promise<Agent> {
  const agent = await getCurrentAgent();
  if (!agent) redirect("/entrar");
  return agent;
}
