// Standalone adaptation of the canonical ESLint rules. Section references point to
// insurance-agent-platform/docs/quality/coding-standards/README.md.
// typescript-eslint loads TypeScript 6 (the `typescript` alias of package.json): it does not support
// TypeScript 7 until 7.1 ships an API (R-05). Types are checked with TypeScript 7 by `npm run typecheck`.
import js from '@eslint/js';
import comments from '@eslint-community/eslint-plugin-eslint-comments/configs';
import next from '@next/eslint-plugin-next';
import n from 'eslint-plugin-n';
import reactHooks from 'eslint-plugin-react-hooks';
import { defineConfig, globalIgnores } from 'eslint/config';
import tseslint from 'typescript-eslint';

export default defineConfig(
  // public/ocr is the third-party runtime copied by scripts/copy-ocr-assets.mjs at build time.
  globalIgnores([
    '**/coverage/',
    '.vercel/',
    '.next/',
    'next-env.d.ts',
    'src/types/database.ts',
    'public/ocr/',
  ]),
  {
    linterOptions: {
      reportUnusedDisableDirectives: 'error',
      reportUnusedInlineConfigs: 'error',
    },
  },
  js.configs.recommended,
  tseslint.configs.strictTypeChecked,
  tseslint.configs.stylisticTypeChecked,
  comments.recommended,
  {
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    plugins: { n },
    rules: {
      // §4.2.2: no type assertions or `!`; `as const` and `satisfies` stay allowed.
      '@typescript-eslint/consistent-type-assertions': ['error', { assertionStyle: 'never' }],
      '@typescript-eslint/no-non-null-assertion': 'error',
      // §4.2.3: no enum, namespace or parameter properties.
      'no-restricted-syntax': [
        'error',
        {
          selector: 'TSEnumDeclaration',
          message: 'No enum: use a union of literals or an `as const` object (§4.2, rule 3).',
        },
      ],
      '@typescript-eslint/no-namespace': 'error',
      '@typescript-eslint/parameter-properties': ['error', { prefer: 'class-property' }],
      // §4.2.4: every switch over a union lists all its cases; a default does not count.
      '@typescript-eslint/switch-exhaustiveness-check': [
        'error',
        { considerDefaultExhaustiveForUnions: false, requireDefaultForNonUnion: true },
      ],
      // §4.2.7: exported functions declare their return type.
      '@typescript-eslint/explicit-module-boundary-types': 'error',
      // §4.2.8: more than three parameters → one object with names.
      '@typescript-eslint/max-params': ['error', { max: 3 }],
      // §4.2.9: named exports only.
      'no-restricted-exports': [
        'error',
        {
          restrictDefaultExports: {
            direct: true,
            named: true,
            defaultFrom: true,
            namedFrom: true,
            namespaceFrom: true,
          },
        },
      ],
      // §4.2.10: `import type` for types and the `node:` prefix for built-in modules.
      '@typescript-eslint/consistent-type-imports': 'error',
      // `import { type X }` keeps an empty runtime import under verbatimModuleSyntax, and
      // dependency-cruiser takes it for type-only: it would slip past engine-domain-spec-types-only.
      '@typescript-eslint/no-import-type-side-effects': 'error',
      'n/prefer-node-protocol': 'error',
      // Relative imports name the .ts file (allowImportingTsExtensions in tsconfig.json): Node runs the
      // TypeScript source with type stripping and there is no compiled .js. tsc already rejects an
      // import without extension (moduleResolution nodenext). Later patterns go in this same list.
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: String.raw`^\.{1,2}/.*\.[cm]?js$`,
              message: 'Import the .ts file: Node runs the TypeScript source and there is no .js.',
            },
          ],
        },
      ],
      // §4.2.11: process.env is read only in platform/config (override below).
      'n/no-process-env': 'error',
      // §4.2.12: the logger, never console.
      'no-console': 'error',
      // §4.2.13: no-floating-promises and no-misused-promises come with strictTypeChecked.
      // §4.2.14: warnings, the signal to split a function.
      complexity: ['warn', 10],
      'max-lines-per-function': ['warn', { max: 60, skipBlankLines: true, skipComments: true }],
      // §4.2.15: explicit boolean conditions; `if (postalCode)` is an error.
      '@typescript-eslint/strict-boolean-expressions': [
        'error',
        { allowString: false, allowNumber: false, allowNullableObject: false },
      ],
      // §16: disabling a rule names it and gives the reason on the same line.
      '@eslint-community/eslint-comments/require-description': 'error',
      '@eslint-community/eslint-comments/no-unlimited-disable': 'error',
    },
  },
  {
    // §4.2.14 flags long functions as the signal to split them. The describe block of a test file is a
    // list of cases, not a function to split.
    files: ['**/*.test.ts'],
    rules: { 'max-lines-per-function': 'off' },
  },
  {
    // §4.2.11: the one place that reads the environment.
    files: ['**/platform/config/**'],
    rules: { 'n/no-process-env': 'off' },
  },
  {
    // JavaScript files (configuration, CommonJS fixtures) are outside tsconfig.json: no type information.
    files: ['**/*.{js,cjs,mjs}'],
    extends: [tseslint.configs.disableTypeChecked],
    // §4.2.7 asks exported functions for a return type; JavaScript has no syntax for one.
    rules: { '@typescript-eslint/explicit-module-boundary-types': 'off' },
  },
  {
    files: ['**/*.cjs'],
    // sourceType commonjs declares require, module and exports; __dirname and __filename come from
    // Node's module wrapper.
    languageOptions: {
      sourceType: 'commonjs',
      globals: { __dirname: 'readonly', __filename: 'readonly' },
    },
    rules: { '@typescript-eslint/no-require-imports': 'off' },
  },
  {
    // §4.2.9: configuration files whose tool requires a default export.
    files: ['*.config.mjs'],
    rules: { 'no-restricted-exports': 'off' },
  },
  {
    // The portal: React hooks and Next.js rules on top of the shared schema rules.
    files: ['src/**/*.{ts,tsx}', 'next.config.ts'],
    plugins: { '@next/next': next, 'react-hooks': reactHooks },
    settings: { next: { rootDir: './' } },
    rules: {
      ...next.configs['core-web-vitals'].rules,
      ...reactHooks.configs.flat.recommended.rules,
      'no-restricted-syntax': [
        'error',
        {
          selector: 'TSEnumDeclaration',
          message: 'No enum: use a union of literals or an `as const` object (§4.2, rule 3).',
        },
        {
          // §11: what react/no-danger checks. eslint-plugin-react 7.37.5 does not run on ESLint 10.
          selector: 'JSXAttribute[name.name="dangerouslySetInnerHTML"]',
          message: 'No dangerouslySetInnerHTML in the portal (§11).',
        },
      ],
    },
  },
  {
    // §4.2.9: Next.js loads these files by their default export (App Router file conventions and
    // next.config.ts), so they are the configuration-like exception the rule allows.
    files: [
      'next.config.ts',
      'src/app/**/{page,layout,not-found,error,loading,template,default}.tsx',
    ],
    rules: { 'no-restricted-exports': 'off' },
  },
);
