// Message pipeline shared by the in-portal test chat and the Kapso webhook.
// Store the customer message, let the bot answer, update the CRM contact, send the replies.
import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { bot } from "@/lib/bot";
import { getChannel } from "@/lib/whatsapp/channel";
import type { AgentEcho, Contact, InboundMessage, Message } from "@/types";
import type { Database, Json } from "@/types/database";

type Db = ReturnType<typeof createAdminClient>;
type ContactRow = Pick<Contact, "id" | "name" | "stage" | "data" | "bot_paused">;
type ContactUpdate = Database["public"]["Tables"]["contacts"]["Update"];
type MessageInsert = Database["public"]["Tables"]["messages"]["Insert"];

const CONTACT_COLUMNS = "id, name, stage, data, bot_paused";
const HISTORY_LIMIT = 30;
const UNIQUE_VIOLATION = "23505";

/** Runs one customer message through the pipeline for a known agent. Returns the bot replies. */
export async function processInbound(
  agentId: string,
  provider: string,
  phoneNumberId: string,
  msg: InboundMessage,
): Promise<{ replies: string[] }> {
  try {
    const db = createAdminClient();
    if (await isDuplicate(db, agentId, msg.providerMessageId)) return { replies: [] };

    const contact = await findOrCreateContact(db, agentId, msg.from, msg.contactName);
    const stored = await insertMessage(db, {
      agent_id: agentId,
      contact_id: contact.id,
      sender: "customer",
      body: msg.text,
      provider_message_id: msg.providerMessageId ?? null,
    });
    if (!stored) return { replies: [] };
    await updateContact(db, agentId, contact.id, { last_message_at: new Date().toISOString() });

    const agent = await loadAgent(db, agentId);
    if (!agent.bot_enabled || contact.bot_paused) return { replies: [] };

    const out = await bot.reply({
      agent: { id: agent.id, name: agent.name },
      contact: { id: contact.id, name: contact.name, stage: contact.stage, data: contact.data },
      history: await loadHistory(db, agentId, contact.id),
      text: msg.text,
    });

    const patch: ContactUpdate = {};
    if (out.data) patch.data = { ...asObject(contact.data), ...out.data };
    if (out.name) patch.name = out.name;
    if (out.stage) patch.stage = out.stage;
    if (Object.keys(patch).length > 0) await updateContact(db, agentId, contact.id, patch);

    // Send first, then store, so the stored reply carries the provider id and only sent replies are saved.
    const channel = getChannel(provider);
    for (const text of out.replies) {
      const sent = await channel.sendText({ phoneNumberId, to: msg.from, text });
      await insertMessage(db, {
        agent_id: agentId,
        contact_id: contact.id,
        sender: "bot",
        body: text,
        provider_message_id: sent.providerMessageId ?? null,
      });
    }
    return { replies: out.replies };
  } catch (error) {
    console.error("processInbound failed", { agentId, provider, from: msg.from, error });
    throw error;
  }
}

/** Customer message from WhatsApp: routes it to the agent that owns the number. */
export async function handleInbound(msg: InboundMessage): Promise<{ replies: string[] }> {
  const connection = await findConnection(createAdminClient(), msg.phoneNumberId);
  if (!connection) {
    console.warn("handleInbound: número sin agente conectado", msg.phoneNumberId);
    return { replies: [] };
  }
  return processInbound(connection.agent_id, connection.provider, msg.phoneNumberId, msg);
}

/** The agent answered from the WhatsApp Business app: store it and pause the bot for that contact. */
export async function handleAgentEcho(echo: AgentEcho): Promise<void> {
  try {
    const db = createAdminClient();
    const connection = await findConnection(db, echo.phoneNumberId);
    if (!connection) {
      console.warn("handleAgentEcho: número sin agente conectado", echo.phoneNumberId);
      return;
    }
    const agentId = connection.agent_id;
    if (await isDuplicate(db, agentId, echo.providerMessageId)) return;

    const contact = await findOrCreateContact(db, agentId, echo.to);
    const stored = await insertMessage(db, {
      agent_id: agentId,
      contact_id: contact.id,
      sender: "agent",
      body: echo.text,
      provider_message_id: echo.providerMessageId ?? null,
    });
    if (!stored) return;
    await updateContact(db, agentId, contact.id, { bot_paused: true, last_message_at: new Date().toISOString() });
  } catch (error) {
    console.error("handleAgentEcho failed", { phoneNumberId: echo.phoneNumberId, to: echo.to, error });
    throw error;
  }
}

// ---------------------------------------------------------------- helpers

async function findConnection(db: Db, phoneNumberId: string) {
  const { data, error } = await db
    .from("whatsapp_connections")
    .select("agent_id, provider")
    .eq("phone_number_id", phoneNumberId)
    .eq("status", "connected")
    .maybeSingle();
  if (error) throw dbError("findConnection", error);
  return data;
}

async function isDuplicate(db: Db, agentId: string, providerMessageId: string | undefined): Promise<boolean> {
  if (!providerMessageId) return false;
  const { data, error } = await db
    .from("messages")
    .select("id")
    .eq("agent_id", agentId)
    .eq("provider_message_id", providerMessageId)
    .maybeSingle();
  if (error) throw dbError("isDuplicate", error);
  return data !== null;
}

async function findOrCreateContact(db: Db, agentId: string, waId: string, contactName?: string): Promise<ContactRow> {
  const { data: found, error } = await db
    .from("contacts")
    .select(CONTACT_COLUMNS)
    .eq("agent_id", agentId)
    .eq("wa_id", waId)
    .maybeSingle();
  if (error) throw dbError("findContact", error);
  if (found) {
    if (found.name || !contactName) return found;
    await updateContact(db, agentId, found.id, { name: contactName });
    return { ...found, name: contactName };
  }

  const { data: created, error: insertError } = await db
    .from("contacts")
    .insert({ agent_id: agentId, wa_id: waId, name: contactName ?? "" })
    .select(CONTACT_COLUMNS)
    .single();
  // A parallel delivery created it first: read that one.
  if (insertError?.code === UNIQUE_VIOLATION) return findOrCreateContact(db, agentId, waId, contactName);
  if (insertError) throw dbError("createContact", insertError);
  return created;
}

/** Returns false when the provider message id was already stored (duplicate delivery). */
async function insertMessage(db: Db, row: MessageInsert): Promise<boolean> {
  const { error } = await db.from("messages").insert(row);
  if (error?.code === UNIQUE_VIOLATION) return false;
  if (error) throw dbError("insertMessage", error);
  return true;
}

async function updateContact(db: Db, agentId: string, contactId: string, patch: ContactUpdate) {
  const { error } = await db.from("contacts").update(patch).eq("agent_id", agentId).eq("id", contactId);
  if (error) throw dbError("updateContact", error);
}

async function loadAgent(db: Db, agentId: string) {
  const { data, error } = await db.from("agents").select("id, name, bot_enabled").eq("id", agentId).single();
  if (error) throw dbError("loadAgent", error);
  return data;
}

/** Last messages of the conversation, oldest first. */
async function loadHistory(db: Db, agentId: string, contactId: string): Promise<Pick<Message, "sender" | "body">[]> {
  const { data, error } = await db
    .from("messages")
    .select("sender, body")
    .eq("agent_id", agentId)
    .eq("contact_id", contactId)
    .order("created_at", { ascending: false })
    .limit(HISTORY_LIMIT);
  if (error) throw dbError("loadHistory", error);
  return data.reverse();
}

function asObject(value: Json): { [key: string]: Json | undefined } {
  return value && typeof value === "object" && !Array.isArray(value) ? value : {};
}

function dbError(step: string, error: { message: string; code?: string }): Error {
  return new Error(`${step}: ${error.message}${error.code ? ` (${error.code})` : ""}`);
}
