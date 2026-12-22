// OCR reliability eval (src/lib/crm/document-extraction/ocr.eval.ts). Not part of `npm test`: it needs
// private photos (OCR_EVAL_DIR) and takes minutes. Run: OCR_EVAL_DIR=... npx vitest run --config vitest.ocr-eval.config.mjs
import { URL, fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  test: {
    include: ['src/**/*.eval.ts'],
  },
});
