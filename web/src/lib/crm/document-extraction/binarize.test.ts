import { describe, expect, it } from 'vitest';
import { binarize, otsuLevel } from './binarize';

describe('otsuLevel', () => {
  it('splits dark print from light paper between the two', () => {
    const grey = Uint8Array.from([...Array<number>(300).fill(40), ...Array<number>(700).fill(210)]);
    const level = otsuLevel(grey);
    expect(level).toBeGreaterThanOrEqual(40);
    expect(level).toBeLessThan(210);
    expect([...new Set(binarize(grey))]).toEqual([0, 255]);
  });
});
