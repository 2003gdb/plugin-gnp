// Deterministic SHA-256 content hashing for import file idempotency and audit trails.
import { createHash } from 'node:crypto';

/** Returns the lowercase hexadecimal SHA-256 digest of raw file bytes or UTF-8 text. */
export function sha256Hex(input: Uint8Array | string): string {
  return createHash('sha256').update(input).digest('hex');
}
