// Kapso signs each webhook with HMAC SHA256 of the raw body, hex, in the X-Webhook-Signature header.
// Source: https://docs.kapso.ai/docs/platform/webhooks/security
import { createHmac, timingSafeEqual } from "node:crypto";

export function verifyKapsoSignature(rawBody: string, signature: string | null, secret: string): boolean {
  if (!signature || !secret) return false;
  const expected = Buffer.from(createHmac("sha256", secret).update(rawBody).digest("hex"), "utf8");
  const given = Buffer.from(signature, "utf8");
  return expected.length === given.length && timingSafeEqual(expected, given);
}
