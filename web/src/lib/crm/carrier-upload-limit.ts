// Per-agent guard for the upload endpoint: one request at a time plus a cap per minute.
// In-memory, so it holds inside one serverless instance only; it stops double clicks and
// loops from one browser. The real serialization is the advisory lock in the SQL (per agent).

export const MAX_UPLOAD_REQUESTS_PER_MINUTE = 60;
const WINDOW_MS = 60_000;

export type UploadSlot =
  | { readonly ok: true; readonly release: () => void }
  | { readonly ok: false; readonly code: 'busy' | 'rate_limited'; readonly error: string };

const inFlight = new Set<string>();
const recent = new Map<string, number[]>();

/** Takes the agent's upload slot, or says why not. Call `release` when the request ends. */
export function acquireUploadSlot(agentId: string, now: number = Date.now()): UploadSlot {
  if (inFlight.has(agentId)) {
    return { ok: false, code: 'busy', error: 'Ya hay una carga en curso. Espera a que termine.' };
  }
  const stamps = (recent.get(agentId) ?? []).filter((at) => now - at < WINDOW_MS);
  if (stamps.length >= MAX_UPLOAD_REQUESTS_PER_MINUTE) {
    recent.set(agentId, stamps);
    return {
      ok: false,
      code: 'rate_limited',
      error: 'Demasiadas cargas seguidas. Espera un minuto e intenta de nuevo.',
    };
  }
  stamps.push(now);
  recent.set(agentId, stamps);
  inFlight.add(agentId);
  return {
    ok: true,
    release: () => {
      inFlight.delete(agentId);
    },
  };
}

/** Test helper: forget all counters. */
export function resetUploadLimits(): void {
  inFlight.clear();
  recent.clear();
}
