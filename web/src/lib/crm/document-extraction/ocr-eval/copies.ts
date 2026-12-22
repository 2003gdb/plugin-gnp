// Eval only (see ../ocr.eval.ts). Worse copies of a real photo, like the ones agents get from clients:
// turned on a table, smaller, blurred, compressed, too dark or too bright, with a lamp's glare. Each
// copy comes from a seed, so every run makes the very same copies and the OCR cache stays valid.
import sharp, { type Sharp } from 'sharp';

export interface Damage {
  /** Degrees the phone was turned; the table shows in the corners. */
  readonly tilt: number;
  /** Part of the original size kept (long side). */
  readonly size: number;
  /** Blur sigma; 0 is sharp. */
  readonly blur: number;
  /** JPEG quality. */
  readonly quality: number;
  /** Brightness factor; 1 is unchanged. */
  readonly light: number;
  /** Where a lamp's glare lands, as parts of width and height, or none. */
  readonly glare?: { readonly x: number; readonly y: number };
  /** Grey of the table seen around a turned document. */
  readonly table: number;
}

export interface Copy {
  /** Name used in the report and the OCR cache: "original", "c01", "c02"… */
  readonly name: string;
  readonly damage?: Damage;
}

/** Same text, same numbers: a 32-bit FNV-1a hash seeds a mulberry32 generator. */
function random(seed: string): () => number {
  let state = 0x811c9dc5;
  for (const char of seed) state = Math.imul(state ^ (char.codePointAt(0) ?? 0), 0x01000193);
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4_294_967_296;
  };
}

const round = (value: number, places: number): number => Number(value.toFixed(places));

function damage(seed: string): Damage {
  const next = random(seed);
  const between = (low: number, high: number): number => low + (high - low) * next();
  const glare = next() < 0.35 ? { x: round(next(), 2), y: round(next(), 2) } : undefined;
  return {
    tilt: round(between(-12, 12), 1),
    size: round(between(0.55, 1), 2),
    blur: next() < 0.5 ? 0 : round(between(0.5, 2), 1),
    quality: Math.round(between(30, 90)),
    light: round(between(0.55, 1.25), 2),
    ...(glare === undefined ? {} : { glare }),
    table: Math.round(between(40, 200)),
  };
}

/** The original photo plus `count` damaged copies of it. */
export function copies(file: string, count: number): Copy[] {
  const damaged = Array.from({ length: count }, (_, index) => {
    const name = `c${String(index + 1).padStart(2, '0')}`;
    return { name, damage: damage(`${file}#${name}`) };
  });
  return [{ name: 'original' }, ...damaged];
}

/** Short label for the report, e.g. "-7.3° 80% blur1.1 q45 light0.8 glare". */
export function describe(copy: Copy): string {
  const d = copy.damage;
  if (d === undefined) return 'original';
  const parts = [`${String(d.tilt)}°`, `${String(Math.round(d.size * 100))}%`];
  if (d.blur > 0) parts.push(`blur${String(d.blur)}`);
  parts.push(`q${String(d.quality)}`, `light${String(d.light)}`);
  if (d.glare !== undefined) parts.push('glare');
  return parts.join(' ');
}

function glareLayer(width: number, height: number, at: { x: number; y: number }): Buffer {
  const radius = Math.round(0.4 * Math.max(width, height));
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${String(width)}" height="${String(height)}">` +
    '<defs><radialGradient id="g"><stop offset="0" stop-color="#fff" stop-opacity="0.85"/>' +
    '<stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>' +
    `<circle cx="${String(Math.round(at.x * width))}" cy="${String(Math.round(at.y * height))}" ` +
    `r="${String(radius)}" fill="url(#g)"/></svg>`;
  return Buffer.from(svg);
}

/** The photo as this copy describes it, ready for the app's own preparation. */
export async function damaged(photo: Buffer, copy: Copy): Promise<Buffer> {
  const d = copy.damage;
  if (d === undefined) return photo;
  const background = { r: d.table, g: d.table, b: d.table };
  const turned = await sharp(photo).rotate(d.tilt, { background }).png().toBuffer();
  const { width } = await sharp(turned).metadata();
  let image: Sharp = sharp(
    await sharp(turned)
      .resize(Math.round(width * d.size))
      .png()
      .toBuffer(),
  );
  if (d.blur > 0) image = image.blur(d.blur);
  if (d.light !== 1) image = image.modulate({ brightness: d.light });
  if (d.glare !== undefined) {
    const lit = await image.png().toBuffer();
    const meta = await sharp(lit).metadata();
    image = sharp(lit).composite([{ input: glareLayer(meta.width, meta.height, d.glare) }]);
  }
  return image.jpeg({ quality: d.quality }).toBuffer();
}
