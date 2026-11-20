// Kapso webhook: WhatsApp messages for every connected agent arrive here.
// Each number gets its own Kapso webhook pointing at this URL (created in completeKapsoConnection).
import { after } from 'next/server';
import { kapsoWebhookSecret } from '@/lib/env';
import { handleAgentEcho, handleInbound, handleMessageFailed } from '@/lib/inbox/handle-inbound';
import { parseKapsoDelivery } from '@/lib/whatsapp/kapso-webhook';
import { readRawBody, verifyKapsoSignature } from '@/lib/whatsapp/kapso-signature';
import { logger } from '@/platform/logger';

export async function POST(request: Request): Promise<Response> {
  const secret = kapsoWebhookSecret();
  if (secret === undefined || secret === '') {
    // A deploy without the secret cannot verify anything. Answer 2xx anyway: Kapso pauses a webhook
    // that keeps failing, and the messages can be fetched again from Kapso once the secret is set.
    logger.error('kapso_webhook_secret_missing');
    return Response.json({ ok: false }, { status: 200 });
  }

  // Verify against the raw bytes Kapso signed, before parsing.
  const raw = await readRawBody(request);
  if (!verifyKapsoSignature(raw.bytes, request.headers.get('x-webhook-signature'), secret)) {
    logger.warn('kapso_webhook_invalid_signature');
    return Response.json({ error: 'Firma inválida' }, { status: 401 });
  }

  let body: unknown;
  try {
    body = JSON.parse(raw.text);
  } catch {
    return Response.json({ error: 'JSON inválido' }, { status: 400 });
  }

  // Repeated deliveries are dropped by messages.provider_message_id (unique), so no idempotency table is needed.
  const events = parseKapsoDelivery(request.headers.get('x-webhook-event'), body);
  // Answer 200 right away (Kapso retries after 10 s); the bot and the WhatsApp send run after the response.
  if (events.length > 0) {
    after(async () => {
      for (const event of events) {
        try {
          if (event.kind === 'inbound') await handleInbound(event.msg);
          else if (event.kind === 'echo') await handleAgentEcho(event.echo);
          else await handleMessageFailed(event.failure);
        } catch (error) {
          logger.error('kapso_webhook_event_failed', { error });
        }
      }
    });
  }
  return Response.json({ ok: true });
}
