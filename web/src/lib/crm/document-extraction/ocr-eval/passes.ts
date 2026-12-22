// Eval only (see ../ocr.eval.ts). The ways one photo can be read before a vote (../vote.ts). Each pass
// starts from the app's own preparation (ocr.ts with ../ocr-settings.ts: size, grey, contrast, straight);
// sharp stands in for the browser canvas. OCR text is cached per file, copy and pass, so changing a
// reader or the vote needs no new OCR run.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import type { Worker } from 'tesseract.js';
import { binarize } from '../binarize';
import { middleGrey, skewAngle } from '../deskew';
import { CONTRAST, MAX_SIDE, SKEW_SIDE } from '../ocr-settings';
import { damaged, type Copy } from './copies';

/**
 * recta: what the app does today. tal-cual: not straightened (only when a tilt was found).
 * binaria: black and white at the Otsu level. sauvola: Tesseract's local threshold, for uneven light.
 * grande: enlarged to 2000 px (only when the photo was smaller).
 */
export const PASSES = ['recta', 'tal-cual', 'binaria', 'sauvola', 'grande'] as const;
export type Pass = (typeof PASSES)[number];

export interface Reading {
  readonly text: string;
  /** Tilt found and undone, in degrees. */
  readonly tilt: number;
  /** OCR time in milliseconds. */
  readonly ms: number;
}

/** Readings of one photo copy; a pass that would repeat recta is left out. */
export type Readings = Partial<Record<Pass, Reading>>;

export interface Run {
  readonly dir: string;
  /** Plain Tesseract, and one set to the Sauvola threshold (thresholding_method 2). */
  readonly ocr: (pass: Pass) => Promise<Worker>;
}

async function appGrey(image: Buffer, enlarge: boolean): Promise<Buffer> {
  const { width, height } = await sharp(image).metadata();
  const long = Math.max(width, height);
  const scale = enlarge ? MAX_SIDE / long : Math.min(1, MAX_SIDE / long);
  return (
    sharp(image)
      .resize(Math.round(width * scale))
      .grayscale()
      // CSS contrast(c): c·x + (1 − c)/2 on a 0–255 scale.
      .linear(CONTRAST, ((1 - CONTRAST) / 2) * 255)
      .png()
      .toBuffer()
  );
}

/** The app's straightening: tilt measured on a small grey copy, turned back on the median grey. */
async function straightened(grey: Buffer): Promise<{ image: Buffer; tilt: number }> {
  const { data, info } = await sharp(grey)
    .resize(SKEW_SIDE, SKEW_SIDE, { fit: 'inside', withoutEnlargement: true })
    .removeAlpha()
    .greyscale()
    .raw()
    .toBuffer({ resolveWithObject: true });
  if (info.channels !== 1) throw new Error(`expected 1 grey channel, got ${String(info.channels)}`);
  const tilt = skewAngle(data, info.width, info.height);
  if (tilt === 0) return { image: grey, tilt };
  const fill = middleGrey(data);
  const background = { r: fill, g: fill, b: fill };
  return { image: await sharp(grey).rotate(-tilt, { background }).png().toBuffer(), tilt };
}

async function blackAndWhite(image: Buffer): Promise<Buffer> {
  const { data, info } = await sharp(image)
    .removeAlpha()
    .greyscale()
    .raw()
    .toBuffer({ resolveWithObject: true });
  if (info.channels !== 1) throw new Error(`expected 1 grey channel, got ${String(info.channels)}`);
  const raw = { width: info.width, height: info.height, channels: 1 } as const;
  return sharp(binarize(new Uint8Array(data)), { raw })
    .png()
    .toBuffer();
}

interface Prepared {
  /** The damaged copy, before the app's preparation. */
  readonly changed: Buffer;
  readonly grey: Buffer;
  readonly straight: Buffer;
  readonly tilt: number;
  readonly small: boolean;
}

async function prepare(photo: Buffer, copy: Copy): Promise<Prepared> {
  const changed = await damaged(photo, copy);
  const { width, height } = await sharp(changed).metadata();
  const grey = await appGrey(changed, false);
  const { image, tilt } = await straightened(grey);
  const small = Math.max(width, height) < 0.95 * MAX_SIDE;
  return { changed, grey, straight: image, tilt, small };
}

/** The image a pass reads, or undefined when it would be the same as recta. */
async function passImage(pass: Pass, base: Prepared): Promise<Buffer | undefined> {
  if (pass === 'recta' || pass === 'sauvola') return base.straight;
  if (pass === 'tal-cual') return base.tilt === 0 ? undefined : base.grey;
  if (pass === 'binaria') return blackAndWhite(base.straight);
  if (!base.small) return undefined;
  return (await straightened(await appGrey(base.changed, true))).image;
}

interface Skipped {
  readonly skip: true;
}

function isKept(value: unknown): value is Reading | Skipped {
  if (typeof value !== 'object' || value === null) return false;
  if ('skip' in value) return value.skip === true;
  return 'text' in value && typeof value.text === 'string' && 'ms' in value && 'tilt' in value;
}

/** Every pass for one copy of one photo, from the cache when it has them. */
export async function readPasses(run: Run, file: string, copy: Copy): Promise<Readings> {
  const folder = join(run.dir, '.cache', 'v2');
  mkdirSync(folder, { recursive: true });
  const photo = readFileSync(join(run.dir, file));
  let base: Promise<Prepared> | undefined;
  const out: Readings = {};
  for (const pass of PASSES) {
    const path = join(folder, `${file}.${copy.name}.${pass}.json`);
    const kept: unknown = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : undefined;
    if (isKept(kept)) {
      if (!('skip' in kept)) out[pass] = kept;
      continue;
    }
    base ??= sharp(photo)
      .rotate()
      .png()
      .toBuffer()
      .then((upright) => prepare(upright, copy));
    const prepared = await base;
    const image = await passImage(pass, prepared);
    if (image === undefined) {
      writeFileSync(path, JSON.stringify({ skip: true }));
      continue;
    }
    const started = performance.now();
    const { data } = await (await run.ocr(pass)).recognize(image);
    const reading = {
      text: data.text,
      tilt: prepared.tilt,
      ms: Math.round(performance.now() - started),
    };
    writeFileSync(path, JSON.stringify(reading));
    out[pass] = reading;
  }
  return out;
}
