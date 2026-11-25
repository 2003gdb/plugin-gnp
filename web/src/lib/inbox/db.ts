// Database steps of the message pipeline. Service role client: callers scope every query by agent.
import 'server-only';
import type { createAdminClient } from '@/lib/supabase/admin';
import type { Agent, Contact, Message, WhatsappConnection } from '@/types';
import type { Database, Json } from '@/types/database';

export type Db = ReturnType<typeof createAdminClient>;
export type ContactRow = Pick<
  Contact,
  'id' | 'name' | 'stage' | 'data' | 'bot_paused' | 'bot_version'
>;
export type ContactUpdate = Database['public']['Tables']['contacts']['Update'];
type MessageInsert = Database['public']['Tables']['messages']['Insert'];

/** One contact of one agent: every contact query is scoped by both. */
export interface ContactRef {
  agentId: string;
  contactId: string;
}

const CONTACT_COLUMNS = 'id, name, stage, data, bot_paused, bot_version';
const HISTORY_LIMIT = 30;
const UNIQUE_VIOLATION = '23505';

export async function findConnection(
  db: Db,
  phoneNumberId: string,
): Promise<Pick<WhatsappConnection, 'agent_id' | 'provider'> | null> {
  const { data, error } = await db
    .from('whatsapp_connections')
    .select('agent_id, provider')
    .eq('phone_number_id', phoneNumberId)
    .eq('status', 'connected')
    .maybeSingle();
  if (error !== null) throw dbError('findConnection', error);
  return data;
}

export async function isDuplicate(
  db: Db,
  agentId: string,
  providerMessageId: string | undefined,
): Promise<boolean> {
  if (providerMessageId === undefined || providerMessageId === '') return false;
  const { data, error } = await db
    .from('messages')
    .select('id')
    .eq('agent_id', agentId)
    .eq('provider_message_id', providerMessageId)
    .maybeSingle();
  if (error !== null) throw dbError('isDuplicate', error);
  return data !== null;
}

export async function findOrCreateContact(
  db: Db,
  customer: { agentId: string; waId: string; contactName?: string | undefined },
): Promise<ContactRow> {
  const { agentId, waId, contactName } = customer;
  const { data: found, error } = await db
    .from('contacts')
    .select(CONTACT_COLUMNS)
    .eq('agent_id', agentId)
    .eq('wa_id', waId)
    .maybeSingle();
  if (error !== null) throw dbError('findContact', error);
  if (found !== null) {
    if (found.name !== '' || contactName === undefined || contactName === '') return found;
    await updateContact(db, { agentId, contactId: found.id }, { name: contactName });
    return { ...found, name: contactName };
  }

  const { data: created, error: insertError } = await db
    .from('contacts')
    .insert({ agent_id: agentId, wa_id: waId, name: contactName ?? '' })
    .select(CONTACT_COLUMNS)
    .single();
  // A parallel delivery created it first: read that one.
  if (insertError?.code === UNIQUE_VIOLATION) return findOrCreateContact(db, customer);
  if (insertError !== null) throw dbError('createContact', insertError);
  return created;
}

export async function loadContact(db: Db, agentId: string, contactId: string): Promise<ContactRow> {
  const { data, error } = await db
    .from('contacts')
    .select(CONTACT_COLUMNS)
    .eq('agent_id', agentId)
    .eq('id', contactId)
    .single();
  if (error !== null) throw dbError('loadContact', error);
  return data;
}

/** Returns false when the provider message id was already stored (duplicate delivery). */
export async function insertMessage(db: Db, row: MessageInsert): Promise<boolean> {
  const { error } = await db.from('messages').insert(row);
  if (error?.code === UNIQUE_VIOLATION) return false;
  if (error !== null) throw dbError('insertMessage', error);
  return true;
}

export async function updateContact(db: Db, ref: ContactRef, patch: ContactUpdate): Promise<void> {
  const { error } = await db
    .from('contacts')
    .update(patch)
    .eq('agent_id', ref.agentId)
    .eq('id', ref.contactId);
  if (error !== null) throw dbError('updateContact', error);
}

/**
 * Saves one bot step only if nobody else moved the bot since `version` was read.
 * Returns false when a parallel message got there first (caller reloads and runs the bot again).
 */
export async function claimBotStep(
  db: Db,
  ref: ContactRef,
  step: { version: number; patch: ContactUpdate },
): Promise<boolean> {
  const { data, error } = await db
    .from('contacts')
    .update({ ...step.patch, bot_version: step.version + 1 })
    .eq('agent_id', ref.agentId)
    .eq('id', ref.contactId)
    .eq('bot_version', step.version)
    .select('id');
  if (error !== null) throw dbError('claimBotStep', error);
  return data.length > 0;
}

/** Puts the bot back where it was when its reply could not be sent, so it asks again next time. */
export async function rollbackBotStep(db: Db, agentId: string, before: ContactRow): Promise<void> {
  const { error } = await db
    .from('contacts')
    .update({
      data: before.data,
      name: before.name,
      stage: before.stage,
      bot_version: before.bot_version + 2,
    })
    .eq('agent_id', agentId)
    .eq('id', before.id)
    .eq('bot_version', before.bot_version + 1); // only if no newer step happened meanwhile
  if (error !== null) throw dbError('rollbackBotStep', error);
}

/** A message WhatsApp reported as not delivered. Provider ids are unique, so no agent scope is needed. */
export async function markMessageFailed(
  db: Db,
  providerMessageId: string,
  reason: string,
): Promise<void> {
  const { error } = await db
    .from('messages')
    .update({ status: 'failed', error: reason })
    .eq('provider_message_id', providerMessageId);
  if (error !== null) throw dbError('markMessageFailed', error);
}

export async function loadAgent(
  db: Db,
  agentId: string,
): Promise<Pick<Agent, 'id' | 'name' | 'bot_enabled'>> {
  const { data, error } = await db
    .from('agents')
    .select('id, name, bot_enabled')
    .eq('id', agentId)
    .single();
  if (error !== null) throw dbError('loadAgent', error);
  return data;
}

/** Last messages of the conversation that reached the customer (or came from them), oldest first. */
export async function loadHistory(
  db: Db,
  agentId: string,
  contactId: string,
): Promise<Pick<Message, 'sender' | 'body'>[]> {
  const { data, error } = await db
    .from('messages')
    .select('sender, body')
    .eq('agent_id', agentId)
    .eq('contact_id', contactId)
    .eq('status', 'sent')
    .order('created_at', { ascending: false })
    .limit(HISTORY_LIMIT);
  if (error !== null) throw dbError('loadHistory', error);
  return data.reverse();
}

export function asObject(value: Json): Record<string, Json | undefined> {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? value : {};
}

function dbError(step: string, error: { message: string; code?: string }): Error {
  const code = error.code !== undefined && error.code !== '' ? ` (${error.code})` : '';
  return new Error(`${step}: ${error.message}${code}`);
}
