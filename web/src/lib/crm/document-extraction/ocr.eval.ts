// How reliable is document reading on real photos, and which mix of reading passes helps most? Runs
// the same OCR as the browser (Tesseract, spa, LSTM) on private photos and on seeded damaged copies of
// them (ocr-eval/copies.ts), reads each copy several ways (ocr-eval/passes.ts), votes (vote.ts), and
// scores every field against the truth file (ocr-eval/report.ts). Photos of real people never go in
// the repo: they live in OCR_EVAL_DIR with a truth.json:
//
//   { "cases": [{ "name": "ine-1", "reader": "ine", "files": ["front.jpg", "back.jpg"],
//                 "expect": { "first_names": "Ana", ... } }] }
//
// Run: OCR_EVAL_DIR=/path/to/private npx vitest run --config vitest.ocr-eval.config.mjs
// OCR_EVAL_COPIES sets the damaged copies per photo (default 10).
// The worst outcome is "wrong but leido": a wrong value shown as read with confidence.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createWorker, OEM, type Worker } from 'tesseract.js';
import { expect, test } from 'vitest';
import { copies, describe } from './ocr-eval/copies';
import { draftReport } from './ocr-eval/draft-check';
import { readPasses, type Pass, type Readings, type Run } from './ocr-eval/passes';
import { report, type Sample } from './ocr-eval/report';
import { truthCases, type Case } from './ocr-eval/score';
import { THRESHOLDS } from './ocr-settings';

// eslint-disable-next-line n/no-process-env -- eval-only: the private folder is given per run, never in the app.
const ENV = process.env;
const DIR = ENV['OCR_EVAL_DIR'] ?? '';
const COPIES = Number(ENV['OCR_EVAL_COPIES'] ?? '10');
const TODAY = new Date();

async function pdfText(file: string): Promise<Readings> {
  const { extractText, getDocumentProxy } = await import('unpdf');
  const pdf = await getDocumentProxy(new Uint8Array(readFileSync(join(DIR, file))));
  const { text } = await extractText(pdf, { mergePages: true });
  return { recta: { text, tilt: 0, ms: 0 } };
}

async function caseSamples(run: Run, item: Case): Promise<Sample[]> {
  if (item.files.every((file) => file.endsWith('.pdf'))) {
    const files = await Promise.all(item.files.map(pdfText));
    return [{ item, copy: 'original', label: '[pdf]', files }];
  }
  const samples: Sample[] = [];
  for (let index = 0; index <= COPIES; index += 1) {
    const files: Readings[] = [];
    const labels: string[] = [];
    for (const file of item.files) {
      const copy = copies(file, COPIES)[index];
      if (copy === undefined) throw new Error('copy');
      files.push(await readPasses(run, file, copy));
      labels.push(describe(copy));
    }
    const name = copies(item.files[0] ?? '', COPIES)[index]?.name ?? '';
    samples.push({ item, copy: name, label: `[${name}: ${labels.join(' / ')}]`, files });
  }
  return samples;
}

test('document reading on damaged copies of real photos', { timeout: 120 * 60_000 }, async () => {
  expect(DIR, 'set OCR_EVAL_DIR to the private folder with truth.json').not.toBe('');
  const cases = truthCases(JSON.parse(readFileSync(join(DIR, 'truth.json'), 'utf8')));
  const options = { langPath: 'public/ocr/lang', gzip: true };
  const workers = new Map<'plain' | 'sauvola', Promise<Worker>>();
  const ocr = (pass: Pass): Promise<Worker> => {
    const kind = pass === 'sauvola' ? 'sauvola' : 'plain';
    const made =
      workers.get(kind) ??
      createWorker('spa', OEM.LSTM_ONLY, options).then(async (worker) => {
        if (kind === 'sauvola') await worker.setParameters({ thresholding_method: THRESHOLDS[1] });
        return worker;
      });
    workers.set(kind, made);
    return made;
  };
  try {
    const samples: Sample[] = [];
    for (const item of cases) samples.push(...(await caseSamples({ dir: DIR, ocr }, item)));
    const text = `${report(samples, TODAY)}\n\n${draftReport(cases, samples)}`;
    writeFileSync(join(DIR, 'report.txt'), text);
    process.stdout.write(`${text}\n`);
  } finally {
    for (const worker of workers.values()) await (await worker).terminate();
  }
});
