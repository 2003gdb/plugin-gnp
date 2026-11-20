// Kapso signs each webhook with HMAC SHA256 of the raw body, hex, in the X-Webhook-Signature header.
// Source: https://docs.kapso.ai/docs/platform/webhooks/security
// The HMAC runs over the bytes that arrived, never over a decoded string (ADR 0004).
import { createHmac, timingSafeEqual } from 'node:crypto';

export function verifyKapsoSignature(
  rawBody: Uint8Array,
  signature: string | null,
  secret: string,
): boolean {
  if (signature === null || signature === '' || secret === '') return false;
  const expected = Buffer.from(createHmac('sha256', secret).update(rawBody).digest('hex'), 'utf8');
  const given = Buffer.from(signature, 'utf8');
  return expected.length === given.length && timingSafeEqual(expected, given);
}

/** The raw body of a signed webhook: the bytes for the signature and their text for JSON. */
export async function readRawBody(request: Request): Promise<{ bytes: Uint8Array; text: string }> {
  const bytes = new Uint8Array(await request.arrayBuffer());
  return { bytes, text: new TextDecoder().decode(bytes) };
}
