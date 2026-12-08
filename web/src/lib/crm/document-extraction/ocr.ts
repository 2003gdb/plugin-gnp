// Browser only: turns a photo or PDF into text on the agent's own device. Photos go to Tesseract
// (served from /ocr, see scripts/copy-ocr-assets.mjs); PDFs give their text layer through unpdf. Nothing
// is uploaded or stored; the text lives in memory until the reader is done with it.
import type { Worker } from 'tesseract.js';

export type TextResult =
  { ok: true; text: string } | { ok: false; error: 'pdf-sin-texto' | 'tipo' | 'lectura' };

const MAX_SIDE = 2000;
/** A reading that takes longer means the worker crashed or ran out of memory. */
const READ_LIMIT_MS = 60_000;
let worker: Promise<Worker> | undefined;
let onProgress: ((share: number) => void) | undefined;

function startWorker(): Promise<Worker> {
  return import('tesseract.js').then(({ createWorker, OEM }) =>
    createWorker('spa', OEM.LSTM_ONLY, {
      workerPath: '/ocr/worker.min.js',
      corePath: '/ocr',
      langPath: '/ocr/lang',
      workerBlobURL: false,
      logger: (m) => {
        if (m.status === 'recognizing text') onProgress?.(m.progress);
      },
    }),
  );
}

function ocrWorker(): Promise<Worker> {
  if (worker !== undefined) return worker;
  const starting = startWorker();
  worker = starting;
  // A failed start is not kept: the next read tries again.
  starting.catch(() => {
    if (worker === starting) worker = undefined;
  });
  return starting;
}

/** Frees the OCR worker (its memory is large); the next read starts a new one. */
export async function releaseOcr(): Promise<void> {
  const current = worker;
  worker = undefined;
  if (current === undefined) return;
  try {
    await (await current).terminate();
  } catch {
    // It never started or already died: nothing left to free.
  }
}

function withinLimit<T>(work: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(new Error('ocr timeout'));
    }, READ_LIMIT_MS);
  });
  return Promise.race([work, late]).finally(() => {
    clearTimeout(timer);
  });
}

/** The photo's size from its header; an unattached <img> loads without decoding the pixels. */
async function imageSize(file: Blob): Promise<{ width: number; height: number }> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    await new Promise<void>((resolve, reject) => {
      image.onload = () => {
        resolve();
      };
      image.onerror = () => {
        reject(new Error('image'));
      };
      image.src = url;
    });
    return { width: image.naturalWidth, height: image.naturalHeight };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Decodes straight to at most about 2000 px, not at full size (a 48 MP photo is ~190 MB of pixels).
 * Only the width is given so the browser keeps the proportions, whatever the photo's orientation.
 */
async function decoded(file: Blob): Promise<ImageBitmap> {
  const orientation = { imageOrientation: 'from-image' } as const;
  try {
    const { width, height } = await imageSize(file);
    const scale = Math.min(1, MAX_SIDE / Math.max(width, height));
    return await createImageBitmap(file, {
      ...orientation,
      resizeWidth: Math.round(width * scale),
      resizeQuality: 'high',
    });
  } catch {
    // Without resize support: decode at full size; prepared() still scales it down.
    return createImageBitmap(file, orientation);
  }
}

/** Scaled to at most 2000 px and in grey: faster, and Tesseract reads printed cards better. */
async function prepared(file: Blob): Promise<HTMLCanvasElement> {
  const bitmap = await decoded(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext('2d');
  if (context === null) throw new Error('canvas 2d unavailable');
  context.filter = 'grayscale(1) contrast(1.2)';
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas;
}

async function imageText(file: Blob, progress: (share: number) => void): Promise<string> {
  const image = await prepared(file);
  const ocr = await ocrWorker();
  onProgress = progress;
  try {
    const { data } = await withinLimit(ocr.recognize(image));
    return data.text;
  } catch (error) {
    // A stuck or crashed worker is dropped so it does not block the next reading.
    await releaseOcr();
    throw error;
  } finally {
    onProgress = undefined;
  }
}

async function pdfText(file: Blob): Promise<string> {
  const { extractText, getDocumentProxy } = await import('unpdf');
  const pdf = await getDocumentProxy(new Uint8Array(await file.arrayBuffer()));
  const { text } = await extractText(pdf, { mergePages: true });
  return text;
}

/** The text of one photo or PDF. A scanned PDF without a text layer asks for a photo instead. */
export async function readFileText(
  file: Blob,
  progress: (share: number) => void,
): Promise<TextResult> {
  try {
    if (file.type === 'application/pdf') {
      const text = await pdfText(file);
      return text.trim().length < 20 ? { ok: false, error: 'pdf-sin-texto' } : { ok: true, text };
    }
    if (!file.type.startsWith('image/')) return { ok: false, error: 'tipo' };
    return { ok: true, text: await imageText(file, progress) };
  } catch {
    // The file's content never goes to the log; the screen says which file failed.
    return { ok: false, error: 'lectura' };
  }
}
