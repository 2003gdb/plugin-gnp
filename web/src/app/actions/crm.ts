'use server';

// CRM server actions for the signed in agent. RLS keeps every query inside the agent's own rows.
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { getCurrentAgent } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { getChannel } from '@/lib/whatsapp/channel';
import { describeSendError, SEND_ERRORS } from '@/lib/whatsapp/send-errors';
import { logger } from '@/platform/logger';
import { STAGES } from '@/types';
import type { ActionResult, ContactData, Stage } from '@/types';

/** Send result: when the message was stored but WhatsApp failed, `stored` tells the form to clear the box. */
export type SendResult = ActionResult | { ok: false; error: string; stored: true };

type Supabase = Awaited<ReturnType<typeof createClient>>;
interface Failure {
  ok: false;
  error: string;
}
type CleanResult = { ok: true; data: ContactData } | Failure;

const SESSION_ERROR = 'Tu sesión terminó. Vuelve a entrar.';
const SAVE_ERROR = 'No se pudo guardar. Intenta de nuevo.';
const SEND_ERROR = 'No se pudo enviar. Intenta de nuevo.';
const INVALID_DATA = 'Datos no válidos.';
const NOT_FOUND = 'No encontramos este cliente.';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_KEY = 40;
const MAX_KEYS = 50;
const MAX_FIELD = 200;
const MAX_MESSAGE = 4096; // WhatsApp text limit

// What the browser sends as contact fields, and what contact.data already holds.
const FieldsInput = z.record(z.string(), z.unknown());
const StoredData = z.record(z.string(), z.json()).catch({});

function fail(error: string): Failure {
  return { ok: false, error };
}

function isText(value: unknown): value is string {
  return typeof value === 'string';
}

function revalidateContact(contactId: string): void {
  revalidatePath('/clientes');
  revalidatePath(`/clientes/${contactId}`);
}

export async function updateStage(contactId: string, stage: Stage): Promise<ActionResult> {
  if (!isText(contactId) || !UUID.test(contactId)) return fail(NOT_FOUND);
  if (!STAGES.some((s) => s.value === stage)) return fail('Etapa no válida.');
  if ((await getCurrentAgent()) === null) return fail(SESSION_ERROR);

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('contacts')
    .update({ stage })
    .eq('id', contactId)
    .select('id');
  if (error !== null) {
    logger.error('update_stage_failed', { error });
    return fail(SAVE_ERROR);
  }
  if (data.length === 0) return fail(NOT_FOUND);
  revalidateContact(contactId);
  return { ok: true };
}

/** Trimmed copy of the submitted fields, or why they cannot be saved. */
function cleanFields(fields: unknown): CleanResult {
  const parsed = FieldsInput.safeParse(fields);
  if (!parsed.success) return fail(INVALID_DATA);
  const entries = Object.entries(parsed.data);
  if (entries.length > MAX_KEYS) return fail(INVALID_DATA);
  const clean: ContactData = {};
  for (const [key, value] of entries) {
    if (key === '' || key.length > MAX_KEY || key === '__proto__' || !isText(value))
      return fail(INVALID_DATA);
    const trimmed = value.trim();
    if (trimmed.length > MAX_FIELD) return fail('Un dato es muy largo.');
    clean[key] = trimmed;
  }
  return { ok: true, data: clean };
}

/** Year and postal code, when given, must be all digits. */
function formatError(clean: ContactData): string | null {
  const year = clean['anio'];
  if (year !== undefined && year !== '' && !/^\d{4}$/.test(year))
    return 'El año debe tener 4 números.';
  const postalCode = clean['codigo_postal'];
  if (postalCode !== undefined && postalCode !== '' && !/^\d{5}$/.test(postalCode))
    return 'El código postal debe tener 5 números.';
  return null;
}

/** Merges fields into contact.data. Empty values remove the key. `nombre` also sets the contact name. */
export async function updateContactData(
  contactId: string,
  fields: ContactData,
): Promise<ActionResult> {
  if (!isText(contactId) || !UUID.test(contactId)) return fail(NOT_FOUND);
  const cleaned = cleanFields(fields);
  if (!cleaned.ok) return cleaned;
  const clean = cleaned.data;
  const invalid = formatError(clean);
  if (invalid !== null) return fail(invalid);
  if ((await getCurrentAgent()) === null) return fail(SESSION_ERROR);

  const supabase = await createClient();
  const { data: contact, error: readError } = await supabase
    .from('contacts')
    .select('name, data')
    .eq('id', contactId)
    .maybeSingle();
  if (readError !== null) {
    logger.error('update_contact_data_read_failed', { error: readError });
    return fail(SAVE_ERROR);
  }
  if (contact === null) return fail(NOT_FOUND);

  const current = StoredData.parse(contact.data);
  const merged = Object.fromEntries([
    ...Object.entries(current).filter(([key]) => !Object.hasOwn(clean, key)),
    ...Object.entries(clean).filter(([, value]) => value !== ''),
  ]);
  const name = clean['nombre'] ?? contact.name;

  const { error } = await supabase
    .from('contacts')
    .update({ data: merged, name })
    .eq('id', contactId);
  if (error !== null) {
    logger.error('update_contact_data_failed', { error });
    return fail(SAVE_ERROR);
  }
  revalidateContact(contactId);
  return { ok: true };
}

export async function toggleBotPaused(contactId: string, paused: boolean): Promise<ActionResult> {
  if (!isText(contactId) || !UUID.test(contactId)) return fail(NOT_FOUND);
  if (typeof paused !== 'boolean') return fail(INVALID_DATA);
  if ((await getCurrentAgent()) === null) return fail(SESSION_ERROR);

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('contacts')
    .update({ bot_paused: paused })
    .eq('id', contactId)
    .select('id');
  if (error !== null) {
    logger.error('toggle_bot_paused_failed', { error });
    return fail(SAVE_ERROR);
  }
  if (data.length === 0) return fail(NOT_FOUND);
  revalidateContact(contactId);
  return { ok: true };
}

interface NewAgentMessage {
  agentId: string;
  contactId: string;
  body: string;
}

/** Stores the agent's message and pauses the bot for the contact. Returns the message id, or null if not stored. */
async function storeAgentMessage(supabase: Supabase, msg: NewAgentMessage): Promise<string | null> {
  const { data: message, error: insertError } = await supabase
    .from('messages')
    .insert({ agent_id: msg.agentId, contact_id: msg.contactId, sender: 'agent', body: msg.body })
    .select('id')
    .single();
  if (insertError !== null) {
    logger.error('send_agent_message_insert_failed', { error: insertError });
    return null;
  }
  const { error: contactError } = await supabase
    .from('contacts')
    .update({ bot_paused: true, last_message_at: new Date().toISOString() })
    .eq('id', msg.contactId);
  if (contactError !== null)
    logger.error('send_agent_message_contact_failed', { error: contactError });
  revalidateContact(msg.contactId);
  return message.id;
}

interface Delivery {
  messageId: string;
  contact: { id: string; wa_id: string };
  connection: { provider: string; phone_number_id: string | null } | null;
  body: string;
}

/** Sends a stored message through the agent's channel; on failure marks it as not sent. */
async function deliver(supabase: Supabase, delivery: Delivery): Promise<SendResult> {
  const { messageId, contact, connection, body } = delivery;
  try {
    if (connection === null) throw new Error(SEND_ERRORS.notConnected);
    const sent = await getChannel(connection.provider).sendText({
      phoneNumberId: connection.phone_number_id ?? '',
      to: contact.wa_id,
      text: body,
    });
    if (sent.providerMessageId !== undefined && sent.providerMessageId !== '') {
      const { error } = await supabase
        .from('messages')
        .update({ provider_message_id: sent.providerMessageId })
        .eq('id', messageId);
      if (error !== null) logger.error('send_agent_message_provider_id_failed', { error });
    }
  } catch (err) {
    logger.error('send_agent_message_send_failed', { error: err });
    const reason = describeSendError(err);
    // Keep the message in the thread, marked as not sent, so the agent knows the customer never got it.
    const { error } = await supabase
      .from('messages')
      .update({ status: 'failed', error: reason })
      .eq('id', messageId);
    if (error !== null) logger.error('send_agent_message_mark_failed', { error });
    revalidateContact(contact.id);
    return { ok: false, stored: true, error: `No se envió. ${reason}` };
  }
  return { ok: true };
}

/** The trimmed message to send, or why it cannot be sent. */
function messageBody(contactId: string, text: string): { ok: true; body: string } | Failure {
  if (!isText(contactId) || !UUID.test(contactId)) return fail(NOT_FOUND);
  if (!isText(text) || text.trim() === '') return fail('Escribe un mensaje.');
  const body = text.trim();
  if (body.length > MAX_MESSAGE) return fail('El mensaje es muy largo.');
  return { ok: true, body };
}

/** Stores the agent's reply, pauses the bot for this contact, then sends it through the agent's channel. */
export async function sendAgentMessage(contactId: string, text: string): Promise<SendResult> {
  const checked = messageBody(contactId, text);
  if (!checked.ok) return checked;
  const { body } = checked;
  const agent = await getCurrentAgent();
  if (agent === null) return fail(SESSION_ERROR);

  const supabase = await createClient();
  const [contactRes, connectionRes] = await Promise.all([
    supabase.from('contacts').select('id, wa_id').eq('id', contactId).maybeSingle(),
    supabase
      .from('whatsapp_connections')
      .select('provider, phone_number_id')
      .eq('agent_id', agent.id)
      .maybeSingle(),
  ]);
  if (contactRes.error !== null || connectionRes.error !== null) {
    logger.error('send_agent_message_read_failed', {
      error: contactRes.error ?? connectionRes.error,
    });
    return fail(SEND_ERROR);
  }
  const contact = contactRes.data;
  if (contact === null) return fail(NOT_FOUND);

  const messageId = await storeAgentMessage(supabase, {
    agentId: agent.id,
    contactId: contact.id,
    body,
  });
  if (messageId === null) return fail(SEND_ERROR);
  return deliver(supabase, { messageId, contact, connection: connectionRes.data, body });
}

export async function setBotEnabled(enabled: boolean): Promise<ActionResult> {
  if (typeof enabled !== 'boolean') return fail(INVALID_DATA);
  const agent = await getCurrentAgent();
  if (agent === null) return fail(SESSION_ERROR);

  const supabase = await createClient();
  const { error } = await supabase
    .from('agents')
    .update({ bot_enabled: enabled })
    .eq('id', agent.id);
  if (error !== null) {
    logger.error('set_bot_enabled_failed', { error });
    return fail(SAVE_ERROR);
  }
  revalidatePath('/ajustes');
  return { ok: true };
}

export async function updateAgentName(name: string): Promise<ActionResult> {
  if (!isText(name)) return fail(INVALID_DATA);
  const trimmed = name.trim();
  if (trimmed === '') return fail('Escribe tu nombre.');
  if (trimmed.length > 80) return fail('El nombre es muy largo.');
  const agent = await getCurrentAgent();
  if (agent === null) return fail(SESSION_ERROR);

  const supabase = await createClient();
  const { error } = await supabase.from('agents').update({ name: trimmed }).eq('id', agent.id);
  if (error !== null) {
    logger.error('update_agent_name_failed', { error });
    return fail(SAVE_ERROR);
  }
  revalidatePath('/ajustes');
  return { ok: true };
}
