// How tilted a photo of a document is. Tesseract reads nothing from a card photographed a few degrees
// off, so ocr.ts turns the photo straight first. Pure: works on grey pixels, no canvas, testable.
//
// Method (projection profile): take the darkest pixels (print), and for each candidate angle count how
// many fall on each row once turned by that angle. When the angle matches the tilt, text lines fall on
// few rows and the counts are sharpest (largest sum of squares).

/** Share of the darkest pixels taken as print. */
const INK_SHARE = 0.08;
const MAX_POINTS = 40_000;
const RANGE = 20;
/** Below this Tesseract reads the photo as it is; turning it would only blur it. */
const MIN_TILT = 1;

/** Grey level below which the given share of pixels falls. */
function levels(grey: Uint8Array): (share: number) => number {
  const histogram = new Array<number>(256).fill(0);
  for (const level of grey) histogram[level] = (histogram[level] ?? 0) + 1;
  return (share) => {
    let seen = 0;
    for (const [level, count] of histogram.entries()) {
      seen += count;
      if (seen > 0 && seen >= grey.length * share) return level;
    }
    return 255;
  };
}

/**
 * The photo's middle grey, to fill the corners a turn leaves. White corners make Tesseract read
 * nothing at all; corners the colour of the card's background are ignored.
 */
export function middleGrey(grey: Uint8Array): number {
  return levels(grey)(0.5);
}

function inkLevel(grey: Uint8Array): number {
  const at = levels(grey);
  const darkest = at(0);
  const median = at(0.5);
  // One flat tone: no print at all.
  if (darkest === median) return -1;
  // A page with little print: the darkest 8% would reach the paper, so stay below halfway to it.
  return Math.min(at(INK_SHARE), Math.floor((darkest + median) / 2));
}

interface Ink {
  readonly xs: readonly number[];
  readonly ys: readonly number[];
  /** Keeps turned row numbers positive. */
  readonly offset: number;
}

function inkPoints(grey: Uint8Array, width: number, height: number): Ink {
  const level = inkLevel(grey);
  const xs: number[] = [];
  const ys: number[] = [];
  for (const [i, value] of grey.entries()) {
    if (value > level) continue;
    xs.push(i % width);
    ys.push(Math.floor(i / width));
  }
  const step = Math.ceil(xs.length / MAX_POINTS);
  const keep = (_: number, i: number): boolean => step <= 1 || i % step === 0;
  return { xs: xs.filter(keep), ys: ys.filter(keep), offset: width + height };
}

function sharpness(ink: Ink, degrees: number): number {
  const angle = (degrees * Math.PI) / 180;
  const sin = Math.sin(angle);
  const cos = Math.cos(angle);
  const rows = new Map<number, number>();
  for (const [i, x] of ink.xs.entries()) {
    const row = Math.round((ink.ys[i] ?? 0) * cos - x * sin + ink.offset);
    rows.set(row, (rows.get(row) ?? 0) + 1);
  }
  let score = 0;
  for (const count of rows.values()) score += count * count;
  return score;
}

function best(ink: Ink, candidates: readonly number[]): number {
  let angle = 0;
  let top = -1;
  for (const degrees of candidates) {
    const score = sharpness(ink, degrees);
    if (score > top) {
      top = score;
      angle = degrees;
    }
  }
  return angle;
}

const range = (from: number, to: number, step: number): number[] =>
  Array.from({ length: Math.round((to - from) / step) + 1 }, (_, i) => from + i * step);

/**
 * Clockwise tilt of the text in degrees (screen coordinates, y down); 0 when straight or unknown.
 * Turning the image by the opposite angle straightens it. `grey` holds one 0–255 value per pixel.
 */
export function skewAngle(grey: Uint8Array, width: number, height: number): number {
  if (width < 2 || height < 2 || grey.length !== width * height) return 0;
  const ink = inkPoints(grey, width, height);
  if (ink.xs.length < 50) return 0;
  const coarse = best(ink, range(-RANGE, RANGE, 1));
  const fine = best(ink, range(coarse - 1, coarse + 1, 0.1));
  const rounded = Math.round(fine * 10) / 10;
  return Math.abs(rounded) < MIN_TILT ? 0 : rounded;
}
