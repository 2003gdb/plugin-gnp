// Web-only suite: shared runtime schemas are vendored; no engine/spec export setup runs here.
import { URL, fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import { noSkippedTests } from './vitest.no-skipped-tests.mts';

export default defineConfig({
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  test: {
    include: ['src/**/*.test.ts'],
    exclude: ['**/node_modules/**', '**/*.int.test.ts'],
    reporters: ['default', noSkippedTests('web')],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['**/*.test.ts', '**/test-support/**', '**/*.eval.ts', '**/ocr-eval/**'],
      reporter: ['text-summary', 'json-summary'],
      thresholds: { lines: 80 },
    },
  },
});
