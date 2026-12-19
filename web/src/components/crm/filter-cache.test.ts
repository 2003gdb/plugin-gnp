import { describe, expect, it, vi } from 'vitest';
import { createFilterCache } from './filter-cache';
import { parseListQuery } from '@/lib/crm/list-query';

const all = parseListQuery({});
const clients = parseListQuery({ tipo: 'cliente' });
const first = { rows: [], more: true };
const filtered = { rows: [], more: false };

describe('client filter navigation', () => {
  it('seeds the first view and shares a single read between prefetch, click and revisit', async () => {
    const fetchPage = vi.fn(() => Promise.resolve(filtered));
    const cache = createFilterCache({ query: all, page: first }, fetchPage);
    expect(cache.peek(all)).toBe(first);
    const hover = cache.load(clients);
    const click = cache.load(clients);
    await Promise.all([hover, click]);
    expect(cache.peek(clients)).toBe(filtered);
    expect(await cache.load(clients)).toBe(filtered);
    expect(fetchPage).toHaveBeenCalledTimes(1);
  });

  it('shows only the exact matching prefix before the full filter is ready, and caches the next page by offset', async () => {
    const row = {
      id: 'a',
      name: 'Ana',
      wa_id: null,
      client_type: 'cliente' as const,
      policy: null,
      insurers: ['GNP', 'Quálitas'],
    };
    const source = { rows: [row, { ...row, id: 'b', insurers: ['GNP'] }], more: true };
    const query = { ...clients, insurer: 'Quálitas' };
    const fetchPage = vi.fn(() => Promise.resolve(filtered));
    const cache = createFilterCache({ query: all, page: source }, fetchPage);
    expect(cache.peek(query, true)).toEqual({ rows: [row], more: true });
    expect(cache.peek(query)).toBeUndefined();
    expect(cache.peek({ ...query, insurer: 'Otro' }, true)).toBeUndefined();
    expect(cache.peek({ ...query, q: 'RFC' }, true)).toBeUndefined();
    await cache.load(query, 1);
    await cache.load(query, 1);
    expect(fetchPage).toHaveBeenCalledExactlyOnceWith(query, 1);
  });

  it('waits for the server on opportunities: no loaded page holds them', () => {
    const cache = createFilterCache({ query: all, page: filtered }, vi.fn());
    expect(cache.peek({ ...all, opps: ['sin_gmm'] })).toBeUndefined();
    expect(cache.peek({ ...all, view: 'polizas', opps: ['sin_gmm'] })).toBeUndefined();
  });

  it('narrows the loaded list by ramo right away, before the server answers', () => {
    const row = {
      id: 'a',
      name: 'Ana',
      wa_id: null,
      client_type: 'cliente' as const,
      policy: null,
      insurers: ['GNP'],
      lines: ['autos', 'vida'],
    };
    const source = { rows: [row, { ...row, id: 'b', lines: ['autos'] }], more: false };
    const cache = createFilterCache({ query: all, page: source }, vi.fn());
    expect(cache.peek({ ...all, line: 'vida' })).toEqual({ rows: [row], more: false });
    expect(cache.peek({ ...all, line: 'hogar' })).toEqual({ rows: [], more: false });
  });

  it('narrows the loaded Pólizas tab by insurer, ramo and estado without asking the server', () => {
    const policy = {
      id: 'p1',
      contactId: 'a',
      clientName: 'Ana',
      phone: null,
      waId: null,
      clientType: 'cliente' as const,
      number: '1',
      line: 'autos',
      insurer: 'GNP',
      state: 'bien' as const,
      urgencyRank: 100,
      urgencyDays: 100,
      urgencyReason: null,
      endOn: '2027-01-01',
      cancelled: false,
    };
    const other = {
      ...policy,
      id: 'p2',
      line: 'vida',
      insurer: 'Quálitas',
      state: 'cancelada' as const,
    };
    const policiesTab = parseListQuery({ vista: 'polizas' });
    const loaded = { rows: [], more: false, policies: [policy, other] };
    const fetchPage = vi.fn();
    const cache = createFilterCache({ query: policiesTab, page: loaded }, fetchPage);
    const ids = (params: Record<string, string>) =>
      cache.peek(parseListQuery({ vista: 'polizas', ...params }))?.policies?.map((p) => p.id);
    expect(ids({ ramo: 'vida' })).toEqual(['p2']);
    expect(ids({ aseguradora: 'GNP' })).toEqual(['p1']);
    expect(ids({ estado: 'cancelada' })).toEqual(['p2']);
    expect(cache.peek(parseListQuery({ vista: 'polizas', q: 'ana' }))).toBeUndefined();
    expect(fetchPage).not.toHaveBeenCalled();
  });

  it('keeps each attention reason in waiting order when one client has two reasons', () => {
    const row = {
      id: 'a',
      name: 'Ana',
      wa_id: null,
      client_type: 'prospecto' as const,
      policy: null,
      insurers: [],
    };
    const queued = {
      rows: [row, { ...row, id: 'b' }],
      more: false,
      attention: {
        counts: { te_busca: 1, pausa: 2, cotizar: 0 },
        info: { a: { reason: 'te_busca' as const, since: null } },
        byReason: {
          pausa: [
            { id: 'b', since: '2026-12-01' },
            { id: 'a', since: '2026-12-02' },
          ],
        },
      },
    };
    const cache = createFilterCache({ query: { ...all, attention: 'todas' }, page: queued }, () =>
      Promise.resolve(filtered),
    );
    const paused = cache.peek({ ...all, attention: 'pausa' });
    expect(paused?.rows.map(({ id }) => id)).toEqual(['b', 'a']);
    expect(paused?.attention?.info['a']).toEqual({ reason: 'pausa', since: '2026-12-02' });
    expect(cache.peek({ ...all, attention: 'cotizar' })?.rows).toEqual([]);
  });

  it('drops in-flight results after an edit and expires old entries', async () => {
    let now = 0;
    const fetchPage = vi.fn(() => Promise.resolve(filtered));
    const cache = createFilterCache({ query: all, page: first }, fetchPage, () => now);
    const old = cache.load(clients);
    cache.clear();
    await old;
    expect(cache.peek(clients)).toBeUndefined();
    await cache.load(clients);
    now += 65_000;
    expect(cache.peek(clients)).toBeUndefined();
    expect(cache.peek(all)).toBeUndefined();
  });

  it('does not cache failures or share data between list instances', async () => {
    const fetchPage = vi
      .fn(() => Promise.resolve(filtered))
      .mockRejectedValueOnce(new Error('offline'));
    const cache = createFilterCache({ query: all, page: first }, fetchPage);
    await expect(cache.load(clients)).rejects.toThrow('offline');
    await cache.load(clients);
    expect(createFilterCache({ query: all, page: first }, fetchPage).peek(clients)).toBeUndefined();
  });
});
