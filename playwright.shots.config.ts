import { defineConfig, devices } from '@playwright/test';

import base, { baseURL, webServer } from './playwright.config';

/**
 * Tasarım karşılaştırma görüntüleri (WEB-118): koro-design hedef görüntüleriyle aynı adda tam sayfa PNG'ler. Normal
 * e2e'ye ve CI'a girmez (ayrı `testDir`); e2e'nin düzeneğini kullanır: API taklidi (`globalSetup`), Next standalone
 * sunucusu (`webServer`, önce `npm run build`), oturum ve `/api/v1/*` yönlendirmesi (`e2e/test.ts`).
 * Yerelde: `/Users/yusssss/Projects/koro-files/scripts/serial.sh npm run shots [-- --yalniz-eksik]`.
 * Çıktı `KORO_SHOTS_DIR`, tasarım deposu `KORO_DESIGN_DIR` (`e2e-shots/ekranlar.spec.ts`).
 */
export default defineConfig({
  testDir: './e2e-shots',
  globalSetup: base.globalSetup,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  // Ekran başına en çok dört görüntü (her biri ayrı sekme, tam sayfa).
  timeout: 5 * 60_000,
  // e2e'nin `test-results/` (hata izleri) klasörüne dokunmasın.
  outputDir: 'test-results/shots',
  reporter: 'list',
  use: {
    ...devices['Desktop Chrome'],
    baseURL,
    viewport: { width: 1280, height: 800 },
    locale: 'tr-TR',
    timezoneId: 'Europe/Istanbul',
    reducedMotion: 'reduce',
    serviceWorkers: 'block',
    trace: 'off',
    // Yerelde kurulu başka bir Chromium (Playwright sürümünün tarayıcısı indirilmemişse): yol ortam değişkeniyle.
    launchOptions: { executablePath: process.env.KORO_SHOTS_CHROMIUM || undefined },
  },
  projects: [{ name: 'chromium' }],
  webServer,
});
