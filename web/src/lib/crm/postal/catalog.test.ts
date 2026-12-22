import { afterEach, describe, expect, it, vi } from 'vitest';
import { read } from '../document-extraction/types';
import { existsSync } from 'node:fs';
import { CATALOG_VERSION, checkedAddress, postalFile } from './catalog';

const respond = (status: number, body: unknown = {}) =>
  vi.fn(() => Promise.resolve(new Response(JSON.stringify(body), { status })));

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('postal catalog loading', () => {
  it('loads one file per prefix, once', async () => {
    const fetch = respond(200, { '20000': ['Aguascalientes', 'Zona Centro'] });
    vi.stubGlobal('fetch', fetch);
    expect(await postalFile('20000')).toEqual({ '20000': ['Aguascalientes', 'Zona Centro'] });
    await postalFile('20010');
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch).toHaveBeenCalledWith(`/cp/${CATALOG_VERSION}/20.json`);
  });

  it('treats a missing file as no such codes and retries after a failure', async () => {
    vi.stubGlobal('fetch', respond(404));
    expect(await postalFile('00100')).toEqual({});
    const failing = respond(500);
    vi.stubGlobal('fetch', failing);
    expect(await postalFile('21000')).toBeUndefined();
    await new Promise((resolve) => setTimeout(resolve, 0));
    await postalFile('21000');
    expect(failing).toHaveBeenCalledTimes(2);
  });

  it('rejects a malformed file and skips the check', async () => {
    vi.stubGlobal('fetch', respond(200, { '22000': 'x' }));
    expect(await postalFile('22000')).toBeUndefined();
    expect(await checkedAddress({ postal_code: read('22000', true) })).toBeUndefined();
    expect(await checkedAddress({ street: read('Calle', true) })).toBeUndefined();
  });

  it('checks an address against its file', async () => {
    vi.stubGlobal('fetch', respond(200, { '23000': ['La Paz', 'Centro'] }));
    const out = await checkedAddress({
      postal_code: read('23000', true),
      colony: read('CENTRO', false),
    });
    expect(out?.municipality).toEqual(read('La Paz', true));
  });

  it('points at a catalog folder that exists', () => {
    const folder = new URL(`../../../../public/cp/${CATALOG_VERSION}/`, import.meta.url);
    expect(existsSync(new URL('06.json', folder))).toBe(true);
  });
});
