import { z } from 'zod';
import { parseEnginePortal } from '@/platform/config/engine-portal';
import { verifyKapsoSignature } from './kapso-signature';

/** Same ingress ceiling as the central receiver, below Vercel's function limit. */
export const RELAY_BODY_LIMIT = 4 * 1024 * 1024;
const metaEnvelope = z.object({
  object: z.literal('whatsapp_business_account'),
  entry: z.array(z.unknown()),
});

export interface WebhookRelayOptions {
  readonly backendUrl: string | undefined;
  readonly bypassSecret: string | undefined;
  readonly secret: string | undefined;
  readonly fetcher?: typeof fetch;
}

type ConfiguredRelay = WebhookRelayOptions & {
  readonly backendUrl: string;
  readonly secret: string;
};

function configuredRelay(options: WebhookRelayOptions): ConfiguredRelay | undefined {
  const { secret } = options;
  if (secret === undefined || secret === '') return undefined;
  try {
    const { backendUrl } = parseEnginePortal(options);
    return backendUrl === undefined ? undefined : { ...options, backendUrl, secret };
  } catch {
    return undefined;
  }
}

function failure(status: number, error: string): Response {
  return Response.json({ error }, { status, headers: { 'Cache-Control': 'no-store' } });
}

async function limitedBody(request: Request): Promise<Uint8Array<ArrayBuffer> | null> {
  if (Number(request.headers.get('content-length')) > RELAY_BODY_LIMIT) return null;
  const reader = request.body?.getReader();
  if (reader === undefined) return new Uint8Array();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > RELAY_BODY_LIMIT) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const raw = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    raw.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return raw;
}

function payloadProblem(raw: Uint8Array): Response | undefined {
  try {
    const body: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(raw));
    if (!metaEnvelope.safeParse(body).success) return failure(422, 'unsupported_webhook_format');
    return undefined;
  } catch {
    return failure(400, 'invalid_json');
  }
}

async function forward(
  request: Request,
  raw: Uint8Array<ArrayBuffer>,
  options: ConfiguredRelay,
): Promise<Response> {
  const headers = new Headers({ 'Content-Type': 'application/json' });
  for (const name of ['x-webhook-signature', 'x-idempotency-key']) {
    const value = request.headers.get(name);
    if (value !== null) headers.set(name, value);
  }
  if (options.bypassSecret !== undefined)
    headers.set('x-vercel-protection-bypass', options.bypassSecret);
  try {
    const response = await (options.fetcher ?? fetch)(
      new URL('/webhooks/kapso', options.backendUrl),
      {
        method: 'POST',
        body: raw.buffer,
        headers,
        cache: 'no-store',
        redirect: 'error',
        signal: AbortSignal.timeout(8_000),
      },
    );
    await response.body?.cancel();
    // Only the central receiver acknowledges storage. Its body/headers never leak through the portal.
    return response.status === 200
      ? new Response(null, { status: 200, headers: { 'Cache-Control': 'no-store' } })
      : failure(502, 'central_receiver_rejected');
  } catch {
    return failure(503, 'central_receiver_unavailable');
  }
}

/** Verify raw bytes first; never translate native Kapso messages or execute a second bot. */
export async function relayKapsoWebhook(
  request: Request,
  options: WebhookRelayOptions,
): Promise<Response> {
  const config = configuredRelay(options);
  if (config === undefined) return failure(503, 'central_receiver_not_configured');
  let raw: Uint8Array<ArrayBuffer> | null;
  try {
    raw = await limitedBody(request);
  } catch {
    return failure(400, 'unreadable_body');
  }
  if (raw === null) return failure(413, 'payload_too_large');
  const signature = request.headers.get('x-webhook-signature')?.toLowerCase() ?? null;
  if (!verifyKapsoSignature(raw, signature, config.secret))
    return failure(401, 'invalid_signature');
  if (request.headers.has('x-webhook-event')) return failure(422, 'unsupported_webhook_format');
  const problem = payloadProblem(raw);
  return problem ?? forward(request, raw, config);
}
