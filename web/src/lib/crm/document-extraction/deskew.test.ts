import { describe, expect, it } from 'vitest';
import { middleGrey, skewAngle } from './deskew';

const WIDTH = 400;
const HEIGHT = 300;

/** White page with eight dashed dark lines (like words on rows), turned clockwise by `degrees`. */
function page(degrees: number): Uint8Array {
  const grey = new Uint8Array(WIDTH * HEIGHT).fill(230);
  const slope = Math.tan((degrees * Math.PI) / 180);
  for (let row = 0; row < 8; row++) {
    const base = 60 + row * 25;
    for (let x = 40; x < 360; x++) {
      if (Math.floor(x / 9) % 3 === 2) continue;
      const y = Math.round(base + (x - WIDTH / 2) * slope);
      for (const dy of [0, 1, 2]) {
        const at = (y + dy) * WIDTH + x;
        if (y + dy >= 0 && y + dy < HEIGHT) grey[at] = 20;
      }
    }
  }
  return grey;
}

describe('skewAngle', () => {
  it.each([4, -7, 12, 2.5])('finds a %s° tilt', (degrees) => {
    expect(Math.abs(skewAngle(page(degrees), WIDTH, HEIGHT) - degrees)).toBeLessThanOrEqual(0.3);
  });

  it('leaves a straight or barely tilted page alone (turning would only blur it)', () => {
    expect(skewAngle(page(0), WIDTH, HEIGHT)).toBe(0);
    expect(skewAngle(page(0.6), WIDTH, HEIGHT)).toBe(0);
  });

  it('fills turned corners with the page middle grey, not white', () => {
    expect(middleGrey(page(4))).toBe(230);
  });

  it('gives 0 for a blank page or pixels that do not match the size', () => {
    expect(skewAngle(new Uint8Array(WIDTH * HEIGHT).fill(255), WIDTH, HEIGHT)).toBe(0);
    expect(skewAngle(new Uint8Array(10), WIDTH, HEIGHT)).toBe(0);
  });
});
