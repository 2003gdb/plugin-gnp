// No test may be left out in silence (verification doctrine, rule 3). A failing hook already fails the
// run, but a skipped test (it.skip, describe.skip, skipIf, context.skip()) or a todo leaves the run green
// with a test that never ran. This reporter, used by vitest.config.mjs and vitest.int.config.mjs, names
// every test that did not run and sets exit code 1.
//
// A skip on purpose is never a loose it.skip: it goes in ALLOWED_SKIPS below, with the file, the full
// name of the test and why, so the reason is reviewed with the change. Today the list is empty.
import path from 'node:path';
import process from 'node:process';
import type { Reporter } from 'vitest/node';

interface AllowedSkip {
  /** The test file, relative to the root. */
  readonly file: string;
  /** The test's full name, with its describe blocks. */
  readonly test: string;
  readonly reason: string;
}

const ALLOWED_SKIPS: readonly AllowedSkip[] = [];

function allowed(file: string, test: string): boolean {
  return ALLOWED_SKIPS.some((skip) => skip.file === file && skip.test === test);
}

/** The reporter for one suite; `suite` names it in the message. */
export function noSkippedTests(suite: string): Reporter {
  return {
    onTestRunEnd(testModules) {
      const left: string[] = [];
      for (const testModule of testModules)
        for (const test of testModule.children.allTests()) {
          const state = test.result().state;
          const file = path.relative(process.cwd(), testModule.moduleId);
          if ((state === 'skipped' || state === 'pending') && !allowed(file, test.fullName))
            left.push(`${file} > ${test.fullName}`);
        }
      if (left.length === 0) return;
      process.stderr.write(
        `\n${String(left.length)} ${suite} test(s) did not run (skipped, todo or after a failed hook):\n` +
          left.map((name) => `  - ${name}\n`).join(''),
      );
      process.exitCode = 1;
    },
  };
}
