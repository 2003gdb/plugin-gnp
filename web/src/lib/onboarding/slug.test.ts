import { describe, expect, it } from 'vitest';
import { SLUG_PATTERN, slugCandidate, slugify } from './slug.ts';

describe('slugify', () => {
  it('drops accents, case and punctuation', () => {
    expect(slugify('César Díaz López')).toBe('cesar-diaz-lopez');
    expect(slugify('  María  José_Núñez. ')).toBe('maria-jose-nunez');
  });

  it('is empty when the name has no letter or digit', () => {
    expect(slugify('—— !!')).toBe('');
  });

  it('cuts a long name without leaving a trailing dash', () => {
    const slug = slugify(`${'a'.repeat(47)} bcd`);
    expect(slug).toBe('a'.repeat(47));
  });
});

describe('slugCandidate', () => {
  it('tries the name first and then a counter', () => {
    expect(slugCandidate('Ana Ruiz', 0)).toBe('ana-ruiz');
    expect(slugCandidate('Ana Ruiz', 1)).toBe('ana-ruiz-2');
    expect(slugCandidate('Ana Ruiz', 2)).toBe('ana-ruiz-3');
  });

  it('falls back when the name gives nothing', () => {
    expect(slugCandidate('', 0)).toBe('agente');
    expect(slugCandidate('!!', 3)).toBe('agente-4');
  });

  it('always fits the pattern the database checks', () => {
    for (const name of ['César Díaz López', '', 'A', 'x'.repeat(200), 'Ñandú 24/7']) {
      for (const attempt of [0, 1, 9]) {
        expect(slugCandidate(name, attempt)).toMatch(SLUG_PATTERN);
      }
    }
  });
});
