// Jotform bridge: a Jotform AI Agent holds the WhatsApp number and asks us what to answer.
// Its "Send API Request" tool posts each customer message here; we run the same pipeline as
// WhatsApp and the test chat, and give the bot's reply back for Jotform to send.
// A trial while agents cannot connect their own number through Meta.
import { jotformApiKey } from '@/lib/env';
import { processInbound } from '@/lib/inbox/handle-inbound';
import { customerId, isValidKey, parseJotformMessage } from '@/lib/jotform/request';
import { createAdminClient } from '@/lib/supabase/admin';
import { logger } from '@/platform/logger';

/** Not "kapso": the pipeline stores the replies and sends nothing; Jotform delivers them. */
const PROVIDER = 'jotform';

const error = (message: string, status: number): Response =>
  Response.json({ error: message }, { status });

/** `{ agent, from, text, name? }` with the key in X-Api-Key. Answers `{ reply }`. */
export async function POST(request: Request): Promise<Response> {
  const key = jotformApiKey();
  if (key === undefined) return error('No disponible', 404);
  if (!isValidKey(request.headers.get('x-api-key'), key)) {
    logger.warn('jotform_invalid_key');
    return error('Clave inválida', 401);
  }

  const message = parseJotformMessage(request.headers.get('content-type'), await request.text());
  if (message === null) return error('Faltan datos: agent, from y text', 400);

  try {
    const agentId = await findAgentId(message.agent);
    if (agentId === null) return error('No existe ese agente', 404);

    const { replies } = await processInbound(agentId, PROVIDER, {
      phoneNumberId: `${PROVIDER}:${agentId}`,
      from: customerId(message.from),
      ...(message.name === undefined ? {} : { contactName: message.name }),
      text: message.text,
    });
    // Jotform shows one message: the bot's replies go together. Empty when the bot is off or paused for this client.
    return Response.json({ reply: replies.join('\n\n') });
  } catch (cause) {
    logger.error('jotform_message_failed', { agent: message.agent, error: cause });
    return error('El asistente no pudo responder. Intenta de nuevo.', 500);
  }
}

async function findAgentId(slug: string): Promise<string | null> {
  const { data, error: queryError } = await createAdminClient()
    .from('agents')
    .select('id')
    .eq('slug', slug)
    .maybeSingle();
  if (queryError !== null) throw new Error(`findAgentId: ${queryError.message}`);
  return data?.id ?? null;
}
