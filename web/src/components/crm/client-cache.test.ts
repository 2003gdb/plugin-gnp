import { describe, expect, it } from 'vitest';
import { createClientCache, createDetailLoader } from './client-cache';
import { CONTACT_A, CONTACT_B, testContact } from './test-contact';
import type { ClientDetail } from '@/lib/crm/client-types';
function pending<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((done, fail) => {
    resolve = done;
    reject = fail;
  });
  return { promise, resolve, reject };
}
describe('CRM-01 · selected detail and session-owned cache', () => {
  it('withholds stale policy data between confirmation and the refreshed card', async () => {
    const request = pending<Response>();
    const cache = createClientCache('session', () => request.promise);
    cache.seed(testContact(CONTACT_A));
    const values: (ClientDetail | undefined)[] = [];
    const loader = createDetailLoader(cache, {
      value: (detail) => {
        values.push(detail);
      },
      error: () => undefined,
    });
    const reload = loader.select(CONTACT_A, 'after-save');
    expect(values).toEqual([undefined]);
    request.resolve(Response.json({ ...testContact(CONTACT_A), name: 'Ficha actualizada' }));
    expect(await reload).toBe(true);
    expect(values.at(-1)?.name).toBe('Ficha actualizada');
  });

  it('keeps B when A resolves first after selecting A then B, both initially uncached', async () => {
    const a = pending<Response>();
    const b = pending<Response>();
    const cache = createClientCache('session-one', (url) =>
      typeof url === 'string' && url.endsWith(CONTACT_A) ? a.promise : b.promise,
    );
    const values: (ClientDetail | undefined)[] = [];
    const errors: (string | undefined)[] = [];
    const loader = createDetailLoader(cache, {
      value: (value) => {
        values.push(value);
      },
      error: (error) => {
        errors.push(error);
      },
    });
    const first = loader.select(CONTACT_A);
    const second = loader.select(CONTACT_B);
    a.resolve(Response.json(testContact(CONTACT_A)));
    await first;
    expect(values.filter((item) => item !== undefined)).toEqual([]);
    b.resolve(Response.json(testContact(CONTACT_B)));
    await second;
    expect(values.at(-1)?.id).toBe(CONTACT_B);
    expect(errors.every((error) => error === undefined)).toBe(true);
  });
  it('ignores late failures and late success after closing, without replacing the chosen contact', async () => {
    const a = pending<Response>();
    const b = pending<Response>();
    const errors: string[] = [];
    const values: (ClientDetail | undefined)[] = [];
    const cache = createClientCache('one', (url) =>
      typeof url === 'string' && url.endsWith(CONTACT_A) ? a.promise : b.promise,
    );
    const loader = createDetailLoader(cache, {
      value: (value) => {
        values.push(value);
      },
      error: (error) => {
        if (error !== undefined) errors.push(error);
      },
    });
    const first = loader.select(CONTACT_A);
    const second = loader.select(CONTACT_B);
    a.reject(new Error('late'));
    await first;
    await loader.select(null);
    b.resolve(Response.json(testContact(CONTACT_B)));
    await second;
    expect(errors).toEqual([]);
    expect(values.every((value) => value === undefined)).toBe(true);
  });
  it('does not share cached personal data between list/session instances', async () => {
    let reads = 0;
    const first = createClientCache('one', () => Promise.resolve(Response.json(testContact())));
    await first.load(CONTACT_A);
    const second = createClientCache('two', () => {
      reads++;
      return Promise.resolve(Response.json({ ...testContact(), name: 'Segunda sesión' }));
    });
    expect(second.get(CONTACT_A)).toBeUndefined();
    expect((await second.load(CONTACT_A)).name).toBe('Segunda sesión');
    expect(reads).toBe(1);
  });
  it('a forced refresh cannot be overwritten by an older prefetch', async () => {
    const older = pending<Response>();
    const newer = pending<Response>();
    let calls = 0;
    const cache = createClientCache('one', () => (++calls === 1 ? older.promise : newer.promise));
    const first = cache.load(CONTACT_A);
    const fresh = cache.load(CONTACT_A, true);
    newer.resolve(Response.json({ ...testContact(), name: 'Actual' }));
    await fresh;
    older.resolve(Response.json({ ...testContact(), name: 'Anterior' }));
    await first;
    expect(cache.get(CONTACT_A)?.name).toBe('Actual');
  });
  it('rejects a valid-shaped response for a different contact', async () => {
    const cache = createClientCache('one', () =>
      Promise.resolve(Response.json(testContact(CONTACT_B))),
    );
    await expect(cache.load(CONTACT_A)).rejects.toThrow('No se pudo cargar');
    expect(cache.get(CONTACT_A)).toBeUndefined();
  });
});
