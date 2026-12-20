import { defineConfig, devices } from '@playwright/test';

import { BASE_URL, WEB_PORT } from './e2e-real/env';

/**
 * Gerçek backend'le kritik akışlar (WEB-055; mock'lu `playwright.config.ts`'ten ayrı). Mock e2e Go'nun kural
 * değişikliklerini (zorunlu alan, yeni kapı) göremez; bu takım gerçek `koro api` + `koro worker` + Mailpit'e karşı koşar.
 * Yığın önceden kurulur (`scripts/e2e-real-stack.sh up`), Next üretim derlemesi (`npm run build` önce) standalone
 * sunucuyla `WEB_PORT`'ta, tarayıcı kenar vekiline (`BASE_URL`; `e2e-real/edge-proxy.ts`) gider. Dosyalar ad
 * sırasıyla, tek işçiyle koşar (akışlar aynı demo verisini paylaşır; taze yığın ister). Yalnız Chromium.
 * CI: `.github/workflows/e2e-real.yml` (PR + main'e push + günlük + elle; OPS-043). Yerelde koşturma (Mac yük kuralı).
 */
export default defineConfig({
  testDir: './e2e-real',
  globalSetup: './e2e-real/global-setup.ts',
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  timeout: 180_000,
  expect: { timeout: 15_000 },
  outputDir: 'test-results/e2e-real',
  reporter: process.env.CI
    ? [['list'], ['html', { open: 'never', outputFolder: 'playwright-report/e2e-real' }]]
    : 'list',
  use: {
    ...devices['Desktop Chrome'],
    baseURL: BASE_URL,
    locale: 'tr-TR',
    timezoneId: 'Europe/Istanbul',
    actionTimeout: 20_000,
    navigationTimeout: 30_000,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium-real' }],
  webServer: {
    // Standalone çıktı statik dosyaları içermez (Dockerfile'daki gibi kopyalanır).
    command: 'cp -R .next/static .next/standalone/.next/ && node .next/standalone/server.js',
    url: `http://127.0.0.1:${WEB_PORT}/healthz`,
    reuseExistingServer: false,
    timeout: 60_000,
    stdout: 'pipe',
    env: {
      PORT: String(WEB_PORT),
      // Konteynerdeki Go revalidate webhook'u için (`KORO_WEB_INTERNAL_URL`, host.docker.internal).
      HOSTNAME: '0.0.0.0',
      KORO_API_INTERNAL_URL: process.env.E2E_REAL_API_URL ?? 'http://127.0.0.1:8080',
      KORO_PUBLIC_SITE_URL: BASE_URL,
      KORO_REVALIDATE_SECRET: process.env.KORO_REVALIDATE_SECRET ?? '',
      KORO_API_WEB_KEY: process.env.KORO_API_WEB_KEY ?? '',
      KORO_NOINDEX: 'true',
      NEXT_TELEMETRY_DISABLED: '1',
    },
  },
});
