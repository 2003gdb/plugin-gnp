// Copies the browser OCR files (tesseract.js worker, LSTM cores and Spanish data) into public/ocr so the
// portal serves them itself: no CDN, and photos of INE or policies never leave the agent's device.
// Runs before `next dev` and `next build`; public/ocr is not committed.
import { copyFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const app = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(app, 'public', 'ocr');
const tesseract = dirname(require.resolve('tesseract.js/package.json'));
const core = dirname(
  createRequire(join(tesseract, 'package.json')).resolve('tesseract.js-core/package.json'),
);
const spa = dirname(require.resolve('@tesseract.js-data/spa/package.json'));

const files = [
  [join(tesseract, 'dist', 'worker.min.js'), 'worker.min.js'],
  ...['', '-simd', '-relaxedsimd'].map((variant) => [
    join(core, `tesseract-core${variant}-lstm.wasm.js`),
    `tesseract-core${variant}-lstm.wasm.js`,
  ]),
  [join(spa, '4.0.0_best_int', 'spa.traineddata.gz'), join('lang', 'spa.traineddata.gz')],
];

mkdirSync(join(out, 'lang'), { recursive: true });
for (const [from, to] of files) copyFileSync(from, join(out, to));
