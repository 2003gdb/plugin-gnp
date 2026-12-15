import { describe, expect, it } from 'vitest';
import { fuzzyMatcher, normalizeSearch, rankMatches } from './fuzzy';

const score = (q: string, text: string): number => fuzzyMatcher(q)(text);

describe('normalizeSearch', () => {
  it('lowercases, drops accents and dashes, and turns punctuation into spaces', () => {
    expect(normalizeSearch('  Méndez, ABC-123  ')).toBe('mendez abc123');
    expect(normalizeSearch('a,b)(%_')).toBe('a b');
  });
});

describe('fuzzyMatcher', () => {
  it('ranks exact above prefix typo above two typos', () => {
    const exact = score('maria', 'maria lopez');
    const typo = score('marai', 'maria lopez');
    expect(exact).toBe(1);
    expect(typo).toBeGreaterThan(0);
    expect(typo).toBeLessThan(exact);
    expect(score('gonsales', 'gonzalez')).toBeGreaterThan(0);
    expect(score('gonsales', 'gonzalez')).toBeLessThan(typo);
  });

  it('finds a person with a typo in every word', () => {
    expect(score('marai lopes', 'maria lopez perez')).toBeGreaterThan(0);
  });

  it('keeps the old substring matches', () => {
    expect(score('ria lop', 'maria lopez')).toBeGreaterThan(0.8);
    expect(score('5512', 'ana 525512345678')).toBeGreaterThan(0.8);
  });

  it('matches case and accents loosely', () => {
    expect(score('MÉNDEZ', 'ana mendez')).toBe(1);
  });

  it('requires every word of the query', () => {
    expect(score('maria gomez', 'maria lopez')).toBe(0);
  });

  it('allows no errors in very short words and one in four or five letters', () => {
    expect(score('ana', 'ani lopez')).toBe(0);
    expect(score('rosa', 'rosi lopez')).toBeGreaterThan(0);
    expect(score('rosa', 'rusi lopez')).toBe(0);
  });

  it('stops at two errors', () => {
    expect(score('hernandes', 'hernandez')).toBeGreaterThan(0);
    expect(score('herrenbez', 'hernandez')).toBe(0);
  });

  it('matches a typed start of a name even with a typo', () => {
    expect(score('marai', 'mariana lopez')).toBeGreaterThan(0);
  });

  it('finds a name typed without the space between words', () => {
    const joined = score('almaalejan', 'alma alejandra perez');
    expect(joined).toBeGreaterThan(0.9);
    expect(joined).toBeLessThan(score('alma alejan', 'alma alejandra perez'));
    expect(score('almaalejandra', 'alma alejandra perez')).toBeGreaterThan(0.9);
    expect(score('almaalegandra', 'alma alejandra perez')).toBeGreaterThan(0); // and a typo
    expect(score('almaalejan', 'alma perez alejandra')).toBe(0); // only neighbours, in order
  });

  it('never makes numbers fuzzy', () => {
    expect(score('5512345678', 'ana 5512345679')).toBe(0);
  });

  it('matches nothing on an empty query', () => {
    expect(score('  ', 'ana')).toBe(0);
  });
});

describe('rankMatches', () => {
  const people = ['Marta Lopez', 'Mario Lopez', 'Maria Lopez', 'Juan Perez'];

  it('drops non matches and puts the closest first', () => {
    const out = rankMatches(people, 'maria', (p) => p);
    expect(out.map((r) => r.item)).toEqual(['Maria Lopez', 'Marta Lopez', 'Mario Lopez']);
    expect(out[0]?.score).toBe(1);
  });

  it('keeps the original order between equal scores', () => {
    const out = rankMatches(['b lopez', 'a lopez'], 'lopez', (p) => p).map((r) => r.item);
    expect(out).toEqual(['b lopez', 'a lopez']);
  });
});
