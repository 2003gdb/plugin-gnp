import { describe, expect, it } from 'vitest';
import { suggestNameParts } from './name-suggestion';

describe('suggestNameParts', () => {
  it('keeps compound surnames and leaves a missing second surname empty', () => {
    expect(suggestNameParts('María José de la Cruz García')).toEqual([
      'María José',
      'de la Cruz',
      'García',
    ]);
    expect(suggestNameParts('Ana Solís')).toEqual(['Ana', 'Solís', '']);
  });
});
