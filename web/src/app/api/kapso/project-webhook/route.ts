// Kapso project webhook: number health for every agent (disconnected, reconnected, account blocked...).
// Created once by ensureProjectWebhook when an agent starts connecting. Message events go to /api/kapso/webhook.
import { kapsoWebhookSecret } from '@/lib/env';
import { applyConnectionChange } from '@/lib/whatsapp/connection-health';
import { parseKapsoProjectEvent } from '@/lib/whatsapp/connection-status';
import { readRawBody, verifyKapsoSignature } from '@/lib/whatsapp/kapso-signature';
import { logger } from '@/platform/logger';

export async function POST(request: Request): Promise<Response> {
  const secret = kapsoWebhookSecret();
  if (secret === undefined || secret === '') {
    // Answer 2xx: Kapso pauses a webhook that keeps failing. Ajustes checks number health live anyway.
    logger.error('kapso_project_webhook_secret_missing');
    return Response.json({ ok: false }, { status: 200 });
  }

  const raw = await readRawBody(request);
  if (!verifyKapsoSignature(raw.bytes, request.headers.get('x-webhook-signature'), secret)) {
    logger.warn('kapso_project_webhook_invalid_signature');
    return Response.json({ error: 'Firma inválida' }, { status: 401 });
  }

  let body: unknown;
  try {
    body = JSON.parse(raw.text);
  } catch {
    return Response.json({ error: 'JSON inválido' }, { status: 400 });
  }

  const change = parseKapsoProjectEvent(request.headers.get('x-webhook-event'), body);
  if (change === null) return Response.json({ ok: true });
  try {
    await applyConnectionChange(change);
  } catch (error) {
    // 500 makes Kapso retry; the Ajustes health check is the backstop if every retry fails.
    logger.error('kapso_project_webhook_failed', { error });
    return Response.json({ error: 'No se pudo guardar' }, { status: 500 });
  }
  return Response.json({ ok: true });
}
