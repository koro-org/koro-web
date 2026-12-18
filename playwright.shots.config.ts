import { defineConfig, devices } from '@playwright/test';

import base, { baseURL, webServer } from './playwright.config';

/**
 * Tasarım karşılaştırma görüntüleri (WEB-118): koro-design hedef görüntüleriyle aynı adda tam sayfa PNG'ler. Normal
 * e2e'ye ve PR'a girmez (ayrı `testDir`; CI'da elle: `.github/workflows/shots.yml`, WEB-140); e2e'nin düzeneğini
 * kullanır: API taklidi (`globalSetup`), Next standalone sunucusu (`webServer`, önce `npm run build`), oturum ve `/api/v1/*` yönlendirmesi (`e2e/test.ts`).
 * Yerelde: `/Users/yusssss/Projects/koro-files/scripts/serial.sh npm run shots [-- --yalniz-eksik]`.
 * Çıktı `KORO_SHOTS_DIR`, tasarım deposu `KORO_DESIGN_DIR` (yoksa hedefsiz; `e2e-shots/ekranlar.spec.ts`).
 */
export default defineConfig({
  testDir: './e2e-shots',
  globalSetup: base.globalSetup,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  // Ekran başına en çok dört görüntü (her biri ayrı sekme, tam sayfa).
  timeout: 5 * 60_000,
  // CI'da iş zaman aşımından önce düzenli bitsin: üretilenler ve özet yüklensin.
  globalTimeout: process.env.CI ? 35 * 60_000 : 0,
  // e2e'nin `test-results/` (hata izleri) klasörüne dokunmasın.
  outputDir: 'test-results/shots',
  reporter: [['list'], ['./e2e-shots/ozet.ts']],
  use: {
    ...devices['Desktop Chrome'],
    baseURL,
    viewport: { width: 1280, height: 800 },
    locale: 'tr-TR',
    timezoneId: 'Europe/Istanbul',
    reducedMotion: 'reduce',
    serviceWorkers: 'block',
    trace: 'off',
    navigationTimeout: 30_000,
    actionTimeout: 15_000,
    // Yerelde kurulu başka bir Chromium (Playwright sürümünün tarayıcısı indirilmemişse): yol ortam değişkeniyle.
    launchOptions: { executablePath: process.env.KORO_SHOTS_CHROMIUM || undefined },
  },
  projects: [{ name: 'chromium' }],
  webServer,
});
