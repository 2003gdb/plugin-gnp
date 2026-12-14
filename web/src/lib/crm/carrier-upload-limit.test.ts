import { beforeEach, describe, expect, it } from 'vitest';
import {
  acquireUploadSlot,
  MAX_UPLOAD_REQUESTS_PER_MINUTE,
  resetUploadLimits,
} from './carrier-upload-limit';

beforeEach(resetUploadLimits);

describe('acquireUploadSlot', () => {
  it('allows one request at a time per agent', () => {
    const first = acquireUploadSlot('a', 0);
    expect(first.ok).toBe(true);
    const second = acquireUploadSlot('a', 1);
    expect(second).toMatchObject({ ok: false, code: 'busy' });
    expect(acquireUploadSlot('b', 1).ok).toBe(true);
    if (first.ok) first.release();
    expect(acquireUploadSlot('a', 2).ok).toBe(true);
  });

  it('caps requests per minute and recovers after the window', () => {
    for (let i = 0; i < MAX_UPLOAD_REQUESTS_PER_MINUTE; i += 1) {
      const slot = acquireUploadSlot('a', i);
      if (slot.ok) slot.release();
    }
    expect(acquireUploadSlot('a', 1_000)).toMatchObject({
      ok: false,
      code: 'rate_limited',
      error: 'Demasiadas cargas seguidas. Espera un minuto e intenta de nuevo.',
    });
    expect(acquireUploadSlot('a', 61_000).ok).toBe(true);
  });
});
