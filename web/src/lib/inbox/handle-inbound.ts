// Message pipeline shared by the in-portal test chat and the Kapso webhook.
// Store the customer message, let the bot answer, update the CRM contact, send the replies.
import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { bot } from "@/lib/bot";
import { getChannel } from "@/lib/whatsapp/channel";
import { describeSendError } from "@/lib/whatsapp/send-errors";
import type { AgentEcho, BotOutput, InboundMessage, MessageFailure } from "@/types";
import {
  asObject,
  claimBotStep,
  findConnection,
  findOrCreateContact,
  insertMessage,
  isDuplicate,
  loadAgent,
  loadContact,
  loadHistory,
  markMessageFailed,
  rollbackBotStep,
  updateContact,
  type ContactRow,
  type ContactUpdate,
  type Db,
} from "./db";

/** A parallel message can win the bot step; after this many tries we give up and log. */
const MAX_BOT_TRIES = 3;

/** Runs one customer message through the pipeline for a known agent. Returns the replies that were sent. */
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

    // Photos, audio, stickers... are notes for the agent. The bot only reads text.
    if (msg.kind === "media") return { replies: [] };

    const agent = await loadAgent(db, agentId);
    if (!agent.bot_enabled) return { replies: [] };

    const step = await runBotStep(db, agent, contact, msg.text);
    if (!step) return { replies: [] };
    return { replies: await sendReplies(db, agentId, provider, phoneNumberId, msg.from, step) };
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

/** WhatsApp could not deliver a message we sent earlier: mark it so the agent sees it in the CRM. */
export async function handleMessageFailed(failure: MessageFailure): Promise<void> {
  await markMessageFailed(createAdminClient(), failure.providerMessageId, failure.error);
}

// ---------------------------------------------------------------- bot step

type BotStep = { out: BotOutput; before: ContactRow };

/**
 * Runs the bot and saves its step with an optimistic lock on contact.bot_version.
 * When two messages from the same customer arrive together, the second one sees the first one's step
 * and runs again on top of it, so questions never repeat or overwrite each other.
 */
async function runBotStep(
  db: Db,
  agent: { id: string; name: string },
  first: ContactRow,
  text: string,
): Promise<BotStep | null> {
  let contact = first;
  for (let attempt = 0; attempt < MAX_BOT_TRIES; attempt++) {
    if (attempt > 0) contact = await loadContact(db, agent.id, contact.id);
    if (contact.bot_paused) return null;

    const out = await bot.reply({
      agent: { id: agent.id, name: agent.name },
      contact: { id: contact.id, name: contact.name, stage: contact.stage, data: contact.data },
      history: await loadHistory(db, agent.id, contact.id),
      text,
    });
    if (await claimBotStep(db, agent.id, contact.id, contact.bot_version, contactPatch(contact, out))) {
      return { out, before: contact };
    }
  }
  throw new Error(`runBotStep: contact ${first.id} kept changing, gave up after ${MAX_BOT_TRIES} tries`);
}

function contactPatch(contact: ContactRow, out: BotOutput): ContactUpdate {
  const patch: ContactUpdate = {};
  if (out.data) patch.data = { ...asObject(contact.data), ...out.data };
  if (out.name) patch.name = out.name;
  if (out.stage) patch.stage = out.stage;
  return patch;
}

/**
 * Sends the bot replies in order. A reply that fails is stored as failed (with the reason) and the rest are not sent.
 * If nothing reached the customer, the bot step is undone so the bot asks again on the next message.
 */
async function sendReplies(
  db: Db,
  agentId: string,
  provider: string,
  phoneNumberId: string,
  to: string,
  step: BotStep,
): Promise<string[]> {
  const channel = getChannel(provider);
  const sent: string[] = [];
  for (const text of step.out.replies) {
    const row = { agent_id: agentId, contact_id: step.before.id, sender: "bot" as const, body: text };
    let providerMessageId: string | undefined;
    try {
      providerMessageId = (await channel.sendText({ phoneNumberId, to, text })).providerMessageId;
    } catch (error) {
      console.error("processInbound send failed", { agentId, to, error });
      await insertMessage(db, { ...row, status: "failed", error: describeSendError(error) });
      if (sent.length === 0) await rollbackBotStep(db, agentId, step.before);
      break;
    }
    await insertMessage(db, { ...row, provider_message_id: providerMessageId ?? null });
    sent.push(text);
  }
  return sent;
}
