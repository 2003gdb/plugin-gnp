"use server";

// CRM server actions for the signed in agent. RLS keeps every query inside the agent's own rows.
import { revalidatePath } from "next/cache";
import { getCurrentAgent } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getChannel } from "@/lib/whatsapp/channel";
import { STAGES, type ActionResult, type ContactData, type Stage } from "@/types";

/** Send result: when the message was stored but WhatsApp failed, `stored` tells the form to clear the box. */
export type SendResult = ActionResult | { ok: false; error: string; stored: true };

const SESSION_ERROR = "Tu sesión terminó. Vuelve a entrar.";
const SAVE_ERROR = "No se pudo guardar. Intenta de nuevo.";
const NOT_FOUND = "No encontramos este cliente.";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_KEY = 40;
const MAX_KEYS = 50;
const MAX_FIELD = 200;
const MAX_MESSAGE = 4096; // WhatsApp text limit

function fail(error: string): { ok: false; error: string } {
  return { ok: false, error };
}

function isText(value: unknown): value is string {
  return typeof value === "string";
}

function revalidateContact(contactId: string) {
  revalidatePath("/clientes");
  revalidatePath(`/clientes/${contactId}`);
}

/** Returns the new contact id so the form can open its page. */
export async function createContact(input: { name: string; phone: string }): Promise<ActionResult<{ id: string }>> {
  if (!input || !isText(input.name) || !isText(input.phone)) return fail("Datos no válidos.");
  const name = input.name.trim();
  const digits = input.phone.replace(/[\s()-]/g, "");
  if (!name) return fail("Escribe el nombre.");
  if (name.length > 100) return fail("El nombre es muy largo.");
  if (!/^\d{10}$/.test(digits)) return fail("El teléfono debe tener 10 dígitos.");

  const agent = await getCurrentAgent();
  if (!agent) return fail(SESSION_ERROR);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("contacts")
    .insert({ agent_id: agent.id, wa_id: `52${digits}`, name })
    .select("id")
    .single();
  if (error) {
    if (error.code === "23505") return fail("Ya tienes un cliente con ese teléfono.");
    console.error("createContact", error);
    return fail(SAVE_ERROR);
  }
  revalidatePath("/clientes");
  return { ok: true, data: { id: data.id } };
}

export async function updateStage(contactId: string, stage: Stage): Promise<ActionResult> {
  if (!isText(contactId) || !UUID.test(contactId)) return fail(NOT_FOUND);
  if (!STAGES.some((s) => s.value === stage)) return fail("Etapa no válida.");
  if (!(await getCurrentAgent())) return fail(SESSION_ERROR);

  const supabase = await createClient();
  const { data, error } = await supabase.from("contacts").update({ stage }).eq("id", contactId).select("id");
  if (error) {
    console.error("updateStage", error);
    return fail(SAVE_ERROR);
  }
  if (!data.length) return fail(NOT_FOUND);
  revalidateContact(contactId);
  return { ok: true };
}

/** Merges fields into contact.data. Empty values remove the key. `nombre` also sets the contact name. */
export async function updateContactData(contactId: string, fields: ContactData): Promise<ActionResult> {
  if (!isText(contactId) || !UUID.test(contactId)) return fail(NOT_FOUND);
  if (!fields || typeof fields !== "object") return fail("Datos no válidos.");
  const entries = Object.entries(fields);
  if (entries.length > MAX_KEYS) return fail("Datos no válidos.");
  const clean: ContactData = {};
  for (const [key, value] of entries) {
    if (!key || key.length > MAX_KEY || key === "__proto__" || !isText(value)) return fail("Datos no válidos.");
    const trimmed = value.trim();
    if (trimmed.length > MAX_FIELD) return fail("Un dato es muy largo.");
    clean[key] = trimmed;
  }
  if (clean.anio && !/^\d{4}$/.test(clean.anio)) return fail("El año debe tener 4 números.");
  if (clean.codigo_postal && !/^\d{5}$/.test(clean.codigo_postal)) return fail("El código postal debe tener 5 números.");
  if (!(await getCurrentAgent())) return fail(SESSION_ERROR);

  const supabase = await createClient();
  const { data: contact, error: readError } = await supabase
    .from("contacts")
    .select("name, data")
    .eq("id", contactId)
    .maybeSingle();
  if (readError) {
    console.error("updateContactData read", readError);
    return fail(SAVE_ERROR);
  }
  if (!contact) return fail(NOT_FOUND);

  const current = (contact.data ?? {}) as ContactData;
  const merged: ContactData = { ...current };
  for (const [key, value] of Object.entries(clean)) {
    if (value) merged[key] = value;
    else delete merged[key];
  }
  const name = "nombre" in clean ? clean.nombre : contact.name;

  const { error } = await supabase.from("contacts").update({ data: merged, name }).eq("id", contactId);
  if (error) {
    console.error("updateContactData", error);
    return fail(SAVE_ERROR);
  }
  revalidateContact(contactId);
  return { ok: true };
}

export async function toggleBotPaused(contactId: string, paused: boolean): Promise<ActionResult> {
  if (!isText(contactId) || !UUID.test(contactId)) return fail(NOT_FOUND);
  if (typeof paused !== "boolean") return fail("Datos no válidos.");
  if (!(await getCurrentAgent())) return fail(SESSION_ERROR);

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("contacts")
    .update({ bot_paused: paused })
    .eq("id", contactId)
    .select("id");
  if (error) {
    console.error("toggleBotPaused", error);
    return fail(SAVE_ERROR);
  }
  if (!data.length) return fail(NOT_FOUND);
  revalidateContact(contactId);
  return { ok: true };
}

/** Stores the agent's reply, pauses the bot for this contact, then sends it through the agent's channel. */
export async function sendAgentMessage(contactId: string, text: string): Promise<SendResult> {
  if (!isText(contactId) || !UUID.test(contactId)) return fail(NOT_FOUND);
  if (!isText(text) || !text.trim()) return fail("Escribe un mensaje.");
  const body = text.trim();
  if (body.length > MAX_MESSAGE) return fail("El mensaje es muy largo.");
  const agent = await getCurrentAgent();
  if (!agent) return fail(SESSION_ERROR);

  const supabase = await createClient();
  const [contactRes, connectionRes] = await Promise.all([
    supabase.from("contacts").select("id, wa_id").eq("id", contactId).maybeSingle(),
    supabase.from("whatsapp_connections").select("provider, phone_number_id").eq("agent_id", agent.id).maybeSingle(),
  ]);
  if (contactRes.error || connectionRes.error) {
    console.error("sendAgentMessage read", contactRes.error ?? connectionRes.error);
    return fail("No se pudo enviar. Intenta de nuevo.");
  }
  const contact = contactRes.data;
  if (!contact) return fail(NOT_FOUND);

  const { data: message, error: insertError } = await supabase
    .from("messages")
    .insert({ agent_id: agent.id, contact_id: contact.id, sender: "agent", body })
    .select("id")
    .single();
  if (insertError) {
    console.error("sendAgentMessage insert", insertError);
    return fail("No se pudo enviar. Intenta de nuevo.");
  }
  const { error: contactError } = await supabase
    .from("contacts")
    .update({ bot_paused: true, last_message_at: new Date().toISOString() })
    .eq("id", contact.id);
  if (contactError) console.error("sendAgentMessage contact", contactError);
  revalidateContact(contact.id);

  const connection = connectionRes.data;
  if (!connection) return { ok: false, stored: true, error: "Tu WhatsApp no está conectado. El mensaje se guardó pero no se envió." };
  try {
    const sent = await getChannel(connection.provider).sendText({
      phoneNumberId: connection.phone_number_id ?? "",
      to: contact.wa_id,
      text: body,
    });
    if (sent.providerMessageId) {
      const { error } = await supabase
        .from("messages")
        .update({ provider_message_id: sent.providerMessageId })
        .eq("id", message.id);
      if (error) console.error("sendAgentMessage provider id", error);
    }
  } catch (err) {
    console.error("sendAgentMessage send", err);
    const reason = err instanceof Error && err.message ? err.message : "Error desconocido.";
    return { ok: false, stored: true, error: `El mensaje se guardó pero no se envió. ${reason}` };
  }
  return { ok: true };
}

export async function setBotEnabled(enabled: boolean): Promise<ActionResult> {
  if (typeof enabled !== "boolean") return fail("Datos no válidos.");
  const agent = await getCurrentAgent();
  if (!agent) return fail(SESSION_ERROR);

  const supabase = await createClient();
  const { error } = await supabase.from("agents").update({ bot_enabled: enabled }).eq("id", agent.id);
  if (error) {
    console.error("setBotEnabled", error);
    return fail(SAVE_ERROR);
  }
  revalidatePath("/ajustes");
  return { ok: true };
}

export async function updateAgentName(name: string): Promise<ActionResult> {
  if (!isText(name)) return fail("Datos no válidos.");
  const trimmed = name.trim();
  if (!trimmed) return fail("Escribe tu nombre.");
  if (trimmed.length > 80) return fail("El nombre es muy largo.");
  const agent = await getCurrentAgent();
  if (!agent) return fail(SESSION_ERROR);

  const supabase = await createClient();
  const { error } = await supabase.from("agents").update({ name: trimmed }).eq("id", agent.id);
  if (error) {
    console.error("updateAgentName", error);
    return fail(SAVE_ERROR);
  }
  revalidatePath("/ajustes");
  return { ok: true };
}
