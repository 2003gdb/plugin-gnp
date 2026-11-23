// In-portal test chat: the signed in agent plays a customer. Uses the same pipeline as WhatsApp.
import { z } from 'zod';
import { getCurrentAgent } from '@/lib/auth';
import { processInbound } from '@/lib/inbox/handle-inbound';
import { createClient } from '@/lib/supabase/server';
import { logger } from '@/platform/logger';

const MAX_TEXT = 2000;
const CUSTOMER_NAME = 'Cliente de prueba';

// Anything that is not `{ text: string }` or `{ reset: true }` counts as an empty message.
const SimulatorInput = z
  .object({ text: z.string().catch(''), reset: z.boolean().catch(false) })
  .catch({ text: '', reset: false });

const simWaId = (agentId: string): string => `sim-${agentId}`;
const error = (message: string, status: number): Response =>
  Response.json({ error: message }, { status });

/**
 * Simulated conversation, oldest first, plus the contact row as stored. The chat reads the messages;
 * /probar?datos=1 also shows the contact and each message's send status.
 */
export async function GET(): Promise<Response> {
  const agent = await getCurrentAgent();
  if (agent === null) return error('Inicia sesión para continuar', 401);

  // Signed in client: RLS limits rows to this agent.
  const supabase = await createClient();
  const { data: contact, error: contactError } = await supabase
    .from('contacts')
    .select('id, name, stage, data, bot_paused, bot_version, created_at, last_message_at')
    .eq('agent_id', agent.id)
    .eq('wa_id', simWaId(agent.id))
    .maybeSingle();
  if (contactError !== null) {
    logger.error('simulador_get_contact_failed', { error: contactError });
    return error('No pudimos cargar la conversación', 500);
  }
  if (contact === null) return Response.json({ messages: [], contact: null });

  const { data: messages, error: messagesError } = await supabase
    .from('messages')
    .select('sender, body, created_at, status, error')
    .eq('agent_id', agent.id)
    .eq('contact_id', contact.id)
    .order('created_at', { ascending: true });
  if (messagesError !== null) {
    logger.error('simulador_get_messages_failed', { error: messagesError });
    return error('No pudimos cargar la conversación', 500);
  }
  return Response.json({ messages, contact });
}

/** Deletes the simulated contact; its messages go with it (on delete cascade). */
async function resetConversation(agentId: string): Promise<Response> {
  const supabase = await createClient();
  const { error: deleteError } = await supabase
    .from('contacts')
    .delete()
    .eq('agent_id', agentId)
    .eq('wa_id', simWaId(agentId));
  if (deleteError !== null) {
    logger.error('simulador_reset_failed', { error: deleteError });
    return error('No pudimos reiniciar la conversación', 500);
  }
  return Response.json({ ok: true });
}

/** `{ text }` sends a customer message and returns the bot replies. `{ reset: true }` starts over. */
export async function POST(request: Request): Promise<Response> {
  const agent = await getCurrentAgent();
  if (agent === null) return error('Inicia sesión para continuar', 401);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return error('JSON inválido', 400);
  }
  const input = SimulatorInput.parse(body);
  if (input.reset) return resetConversation(agent.id);

  const text = input.text.trim();
  if (text === '') return error('Escribe un mensaje', 400);
  if (text.length > MAX_TEXT)
    return error(`El mensaje es muy largo (máximo ${String(MAX_TEXT)} caracteres)`, 400);

  try {
    const { replies } = await processInbound(agent.id, 'test', {
      phoneNumberId: `sim:${agent.id}`,
      from: simWaId(agent.id),
      contactName: CUSTOMER_NAME,
      text,
    });
    return Response.json({ replies });
  } catch {
    // processInbound already logged the cause.
    return error('El asistente no pudo responder. Intenta de nuevo.', 500);
  }
}
