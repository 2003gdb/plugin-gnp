import { describe, expect, it, vi } from 'vitest';
import { collectRanked } from './clients-ranked';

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
