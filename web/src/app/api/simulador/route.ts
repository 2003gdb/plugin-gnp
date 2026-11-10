// In-portal test chat: the signed in agent plays a customer. Uses the same pipeline as WhatsApp.
import { getCurrentAgent } from "@/lib/auth";
import { processInbound } from "@/lib/inbox/handle-inbound";
import { createClient } from "@/lib/supabase/server";

const MAX_TEXT = 2000;
const CUSTOMER_NAME = "Cliente de prueba";

const simWaId = (agentId: string) => `sim-${agentId}`;
const error = (message: string, status: number) => Response.json({ error: message }, { status });

/** Simulated conversation, oldest first. */
export async function GET() {
  const agent = await getCurrentAgent();
  if (!agent) return error("Inicia sesión para continuar", 401);

  // Signed in client: RLS limits rows to this agent.
  const supabase = await createClient();
  const { data: contact, error: contactError } = await supabase
    .from("contacts")
    .select("id")
    .eq("agent_id", agent.id)
    .eq("wa_id", simWaId(agent.id))
    .maybeSingle();
  if (contactError) {
    console.error("simulador GET contact", contactError);
    return error("No pudimos cargar la conversación", 500);
  }
  if (!contact) return Response.json({ messages: [] });

  const { data: messages, error: messagesError } = await supabase
    .from("messages")
    .select("sender, body, created_at")
    .eq("agent_id", agent.id)
    .eq("contact_id", contact.id)
    .order("created_at", { ascending: true });
  if (messagesError) {
    console.error("simulador GET messages", messagesError);
    return error("No pudimos cargar la conversación", 500);
  }
  return Response.json({ messages });
}

/** `{ text }` sends a customer message and returns the bot replies. `{ reset: true }` starts over. */
export async function POST(request: Request) {
  const agent = await getCurrentAgent();
  if (!agent) return error("Inicia sesión para continuar", 401);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return error("JSON inválido", 400);
  }
  const input = body && typeof body === "object" ? (body as { text?: unknown; reset?: unknown }) : {};

  if (input.reset === true) {
    const supabase = await createClient();
    // Messages go with the contact (on delete cascade).
    const { error: deleteError } = await supabase
      .from("contacts")
      .delete()
      .eq("agent_id", agent.id)
      .eq("wa_id", simWaId(agent.id));
    if (deleteError) {
      console.error("simulador reset", deleteError);
      return error("No pudimos reiniciar la conversación", 500);
    }
    return Response.json({ ok: true });
  }

  const text = typeof input.text === "string" ? input.text.trim() : "";
  if (!text) return error("Escribe un mensaje", 400);
  if (text.length > MAX_TEXT) return error(`El mensaje es muy largo (máximo ${MAX_TEXT} caracteres)`, 400);

  const phoneNumberId = `sim:${agent.id}`;
  try {
    const { replies } = await processInbound(agent.id, "test", phoneNumberId, {
      phoneNumberId,
      from: simWaId(agent.id),
      contactName: CUSTOMER_NAME,
      text,
    });
    return Response.json({ replies });
  } catch {
    // processInbound already logged the cause.
    return error("El asistente no pudo responder. Intenta de nuevo.", 500);
  }
}
