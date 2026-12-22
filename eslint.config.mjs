import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';
import prettier from 'eslint-config-prettier/flat';

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  prettier,
  {
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
    },
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    // instrumentation.ts: Next'in belgelediği `process.env.NEXT_RUNTIME` kalıbı (derlemede sabitlenir).
    // i18n/routing.ts: tarayıcıda da çalışır, yalnız `NODE_ENV` (derlemede sabitlenir; WEB-223).
    ignores: [
      'src/lib/env.ts',
      'src/lib/env.test.ts',
      'src/proxy.ts',
      'src/instrumentation.ts',
      'src/i18n/routing.ts',
    ],
    rules: {
      'no-restricted-properties': [
        'error',
        {
          object: 'process',
          property: 'env',
          message: 'Ortam değişkenlerini `@/lib/env` (serverEnv) üzerinden oku.',
        },
      ],
    },
  },
  {
    // Playwright fikstürlerinin `use` parametresi React kancası değil (WEB-048c, WEB-055).
    files: ['e2e/**/*.ts', 'e2e-real/**/*.ts'],
    rules: { 'react-hooks/rules-of-hooks': 'off' },
  },
  {
    // WEB-216: sahte veri ve testler gerçek günü okumaz, yoksa gün geçince kod değişmeden kırılır.
    files: ['e2e/**/*.ts'],
    ignores: ['e2e/clock.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        ...[
          "NewExpression[callee.name='Date'][arguments.length=0]",
          "CallExpression[callee.name='Date']",
          "MemberExpression[object.name='Date'][property.name='now']",
        ].map((selector) => ({
          selector,
          message: 'Gerçek günü okuma: `e2e/clock.ts` `E2E_NOW` (WEB-216).',
        })),
      ],
    },
  },
  {
    // Playwright'ın kendi `test`'i sayfaya takımın saatini vermez (WEB-216).
    files: ['e2e/**/*.ts'],
    ignores: ['e2e/test.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: '@playwright/test',
              importNames: ['test'],
              message: '`test` ve `expect` `./test`ten alınır.',
            },
          ],
        },
      ],
    },
  },
  globalIgnores([
    '.next/**',
    'out/**',
    'build/**',
    'next-env.d.ts',
    'src/lib/api/generated/**',
    'coverage/**',
    'playwright-report/**',
    'test-results/**',
    'lighthouse-report/**',
    // CI'da Opengrep adımının geçici kural deposu (WEB-080).
    '.opengrep-rules/**',
  ]),
]);
