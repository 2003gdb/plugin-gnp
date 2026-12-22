// Black and white copy of a grey photo, one of the ways a document is read (see vote.ts). Otsu's
// method picks the grey level that best splits print from paper. Pure: no canvas, testable.

/** Grey level at or below which a pixel is print (Otsu). */
export function otsuLevel(grey: Uint8Array): number {
  const histogram = new Array<number>(256).fill(0);
  for (const level of grey) histogram[level] = (histogram[level] ?? 0) + 1;
  let total = 0;
  for (const [level, count] of histogram.entries()) total += level * count;
  let below = 0;
  let belowSum = 0;
  let best = 0;
  let level = 127;
  for (const [at, count] of histogram.entries()) {
    below += count;
    if (below === 0) continue;
    const above = grey.length - below;
    if (above === 0) break;
    belowSum += at * count;
    const meanBelow = belowSum / below;
    const meanAbove = (total - belowSum) / above;
    const spread = below * above * (meanBelow - meanAbove) ** 2;
    if (spread > best) {
      best = spread;
      level = at;
    }
  }
  return level;
}

/** Each pixel to black (0) or white (255) at the Otsu level, in place. */
export function binarize(grey: Uint8Array): Uint8Array {
  const level = otsuLevel(grey);
  for (const [i, value] of grey.entries()) grey[i] = value <= level ? 0 : 255;
  return grey;
}
