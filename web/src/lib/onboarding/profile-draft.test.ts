import { describe, expect, it } from 'vitest';
import { parseDraft } from './profile-draft';

const values = { description: 'Hola', publicEmail: 'a@b.mx', city: 'Puebla, Puebla' };

describe('parseDraft', () => {
  it('reads a saved draft', () => {
    expect(parseDraft(JSON.stringify({ values, furthest: 3 }), 4)).toEqual({ values, furthest: 3 });
  });

  it('keeps the furthest screen inside the wizard', () => {
    expect(parseDraft(JSON.stringify({ values, furthest: 99 }), 4)?.furthest).toBe(4);
    expect(parseDraft(JSON.stringify({ values, furthest: -2 }), 4)?.furthest).toBe(1);
  });

  it('ignores anything that is not a draft', () => {
    expect(parseDraft('', 4)).toBeUndefined();
    expect(parseDraft('not json', 4)).toBeUndefined();
    expect(parseDraft('42', 4)).toBeUndefined();
    expect(parseDraft(JSON.stringify({ values, furthest: 'x' }), 4)).toBeUndefined();
    expect(parseDraft(JSON.stringify({ values: { city: 1 }, furthest: 2 }), 4)).toBeUndefined();
  });
});
