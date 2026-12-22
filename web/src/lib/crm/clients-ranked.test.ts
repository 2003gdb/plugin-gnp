import { describe, expect, it, vi } from 'vitest';
import { collectRanked, rankContactCandidates } from './clients-ranked';

describe('rankContactCandidates', () => {
  const candidates = [
    {
      id: '1',
      name: 'José Carlos García López',
      search_text: 'jose carlos garcia lopez 525512345678 galj850101ab1',
      phone: '+525512345678',
      rfc: 'GALJ850101AB1',
    },
    {
      id: '2',
      name: 'María Fernanda Pérez',
      search_text: 'maria fernanda perez 525598765432 pefm900202cd2',
      phone: '+525598765432',
      rfc: 'PEFM900202CD2',
    },
    {
      id: '3',
      name: 'Carlos G. Martínez',
      search_text: 'carlos g martinez',
      phone: null,
      rfc: null,
    },
  ];

  it('matches without accents, out of order, skipping middle names, or with typos', () => {
    expect(rankContactCandidates(candidates, 'jose garcia').map((c) => c.id)).toEqual(['1']);
    expect(rankContactCandidates(candidates, 'lopez jose').map((c) => c.id)).toEqual(['1']);
    expect(rankContactCandidates(candidates, 'maria peres').map((c) => c.id)).toEqual(['2']);
    expect(rankContactCandidates(candidates, 'GALJ850101').map((c) => c.id)).toEqual(['1']);
    expect(rankContactCandidates(candidates, '5598765432').map((c) => c.id)).toEqual(['2']);
  });

  it('ignores queries shorter than two normalized characters', () => {
    expect(rankContactCandidates(candidates, 'a')).toEqual([]);
    expect(rankContactCandidates(candidates, '  ')).toEqual([]);
  });
});

describe('collectRanked', () => {
  const ids = Array.from({ length: 250 }, (_, i) => String(i));
  // The list's filters keep the even ids; the database answers in reverse.
  const load = vi.fn((chunk: string[]) =>
    Promise.resolve(chunk.filter((id) => Number(id) % 2 === 0).reverse().map((id) => ({ id }))),
  );

  it('keeps rank order, reads a chunk at a time and stops once it has enough', async () => {
    load.mockClear();
    const rows = await collectRanked(ids, 60, load);
    expect(load).toHaveBeenCalledTimes(2); // 50 per chunk of 100: two chunks reach 60
    expect(rows.map((r) => r.id).slice(0, 3)).toEqual(['0', '2', '4']);
    expect(rows).toHaveLength(100);
  });

  it('reads everything when it needs everything, and nothing when there is nothing to read', async () => {
    load.mockClear();
    expect(await collectRanked(ids, Infinity, load)).toHaveLength(125);
    expect(load).toHaveBeenCalledTimes(3);
    load.mockClear();
    expect(await collectRanked([], Infinity, load)).toEqual([]);
    expect(load).not.toHaveBeenCalled();
  });
});
