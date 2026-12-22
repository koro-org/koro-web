import { defineConfig } from '@playwright/test';

import './lighthouse/real-clock';
import base, { baseURL, webServer } from './playwright.config';

/**
 * Mobil Lighthouse ölçümü (WEB-080; uyum E-3, MVP 8). `ci.yml` `lighthouse` işinde, e2e parçalarıyla aynı derleme
 * (`build` işinin artifact'i; ikinci build yok) ve API taklidiyle: Playwright yalnız düzeneği kurar (`globalSetup` taklidi, `webServer` Next'i), ölçümü
 * `lighthouse/public-pages.spec.ts` içinden `@lhci/cli` yapar; tarayıcı fikstürü açılmaz. Eşikler `lighthouserc.json`.
 * Yerelde koşturma (Mac yük kuralı); yalnız CI.
 */
export default defineConfig({
  testDir: './lighthouse',
  // `*.test.ts` birim testidir (Vitest).
  testMatch: '**/*.spec.ts',
  globalSetup: base.globalSetup,
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  // Beş sayfa × üç koşu, mobil benzetimli kısıtlama: birkaç dakika.
  timeout: 15 * 60_000,
  // e2e'nin `test-results/` (hata izleri) klasörüne dokunmasın.
  outputDir: 'test-results/lighthouse',
  reporter: 'list',
  use: { baseURL },
  webServer: {
    ...webServer,
    // SEO kategorisi üretimdeki gibi ölçülsün (e2e'de noindex açık).
    env: { ...webServer.env, KORO_NOINDEX: 'false' },
  },
});
