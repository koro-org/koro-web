import { defineConfig, devices } from '@playwright/test';

/**
 * Uçtan uca: 360 px + erişilebilirlik (WEB-048c). Go'suz: API taklidi koşucu sürecinde (`e2e/global-setup.ts`),
 * Next üretim derlemesi (`npm run build` önce) standalone sunucuyla. Yalnız Chromium; CI'da ayrı işler (`ci.yml` `e2e-shard`).
 * Yerelde: `npm run e2e` (önce build).
 */
const PORT = Number(process.env.E2E_PORT ?? 3100);
const MOCK_API_PORT = Number(process.env.E2E_MOCK_API_PORT ?? 4010);
// `localhost` (127.0.0.1 değil): Next standalone, dil yeniden yazmasının adresini `localhost` ile kurar; başka bir
// loopback adıyla gelen istekte yeniden yazma dış adres sayılır ve yönlendirme döngüsüne girer.
export const baseURL = `http://localhost:${PORT}`;

/** Next standalone sunucusu (API taklidine bağlı); Lighthouse yapılandırması da kullanır (WEB-080). */
export const webServer = {
  // Standalone çıktı statik dosyaları içermez (Dockerfile'daki gibi kopyalanır).
  command: 'cp -R .next/static .next/standalone/.next/ && node .next/standalone/server.js',
  url: `${baseURL}/healthz`,
  reuseExistingServer: false,
  timeout: 60_000,
  env: {
    PORT: String(PORT),
    HOSTNAME: '0.0.0.0',
    KORO_API_INTERNAL_URL: `http://127.0.0.1:${MOCK_API_PORT}`,
    KORO_PUBLIC_SITE_URL: baseURL,
    KORO_NOINDEX: 'true',
    // WEB-079: sorumlu ifşa sayfası ve security.txt iletişimli hâliyle sınanır (boş durum birim testinde).
    KORO_SECURITY_CONTACT: 'guvenlik@koro.example',
    // WEB-092: KoroBot bilgi sayfası iletişimli hâliyle sınanır (ayarsız hâli birim testinde).
    KORO_BOT_CONTACT: 'bot@koro.example',
    // WEB-174: "Üniversiteler için" iletişim düğmesi ayarlı hâliyle sınanır (ayarsız hâli birim testinde).
    KORO_UNIVERSITY_CONTACT: 'universiteler@koro.example',
    // WEB-093: bileşen önizleme sayfası rota envanterinde (axe + 360 px + CSP) ve `e2e/components.spec.ts`'te sınanır.
    KORO_COMPONENT_PREVIEW: 'on',
    NEXT_TELEMETRY_DISABLED: '1',
  },
};

/**
 * Aynı derlemenin bileşen önizlemesi kapalı (üretim varsayılanı) ikinci sunucusu: `/bilesenler` gerçek 404 döner mi
 * (WEB-185, `e2e/http-status.spec.ts`). Statik dosyaları ilk sunucu kopyalar; bu sunucu yalnız durum kodu için.
 */
const PREVIEW_OFF_PORT = PORT + 1;
export const previewOffURL = `http://localhost:${PREVIEW_OFF_PORT}`;
const previewOffServer = {
  ...webServer,
  command: 'node .next/standalone/server.js',
  url: `${previewOffURL}/healthz`,
  env: {
    ...webServer.env,
    PORT: String(PREVIEW_OFF_PORT),
    KORO_PUBLIC_SITE_URL: previewOffURL,
    KORO_COMPONENT_PREVIEW: 'off',
  },
};

/**
 * Metin sığma ölçümünün (WEB-206, `e2e/text-fit.spec.ts`) saati: Next sunucusu, API taklidi ve tarayıcı aynı anda
 * durur, tarihler koşunun gününe göre değişmez. Başka bir günü denemek için `E2E_FROZEN_NOW`.
 */
export const FROZEN_NOW = process.env.E2E_FROZEN_NOW ?? '2026-12-23T11:48:00Z';

/** Uzun adlı API taklidi (`e2e/long-names.ts`); ayrı süreç, çünkü saati durmuş. */
const longNamesApi = {
  command:
    'node --import ./e2e/frozen-clock.mjs --import ./e2e/ts-resolve.mjs e2e/long-names-server.ts',
  port: MOCK_API_PORT + 1,
  reuseExistingServer: false,
  timeout: 60_000,
  env: { PORT: String(MOCK_API_PORT + 1), E2E_FROZEN_NOW: FROZEN_NOW },
};

/**
 * Aynı derlemenin uzun adlı taklide bağlı üçüncü sunucusu. Ayrı süreç: public okumaların önbelleği (`use cache`)
 * sunucunun belleğinde, uzun adlar öteki testlere karışmaz.
 */
const LONG_NAMES_PORT = PORT + 2;
export const longNamesURL = `http://localhost:${LONG_NAMES_PORT}`;
const longNamesServer = {
  ...webServer,
  command: 'node --import ./e2e/frozen-clock.mjs .next/standalone/server.js',
  url: `${longNamesURL}/healthz`,
  env: {
    ...webServer.env,
    PORT: String(LONG_NAMES_PORT),
    KORO_API_INTERNAL_URL: `http://127.0.0.1:${MOCK_API_PORT + 1}`,
    KORO_PUBLIC_SITE_URL: longNamesURL,
    E2E_FROZEN_NOW: FROZEN_NOW,
  },
};

export default defineConfig({
  testDir: './e2e',
  globalSetup: './e2e/global-setup.ts',
  fullyParallel: false,
  // WEB-059: rota envanteri (~220 sayfa) CI'da iki işçide (sayfa testleri `mode: 'parallel'`); yerelde tek işçi.
  // OPS-043: CI'da dört parça (`--shard`, ci.yml `e2e-shard`; envanter testleri bağımsız, parçalara tek tek dağılır).
  workers: process.env.CI ? 2 : 1,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  timeout: 60_000,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    ...devices['Desktop Chrome'],
    baseURL,
    viewport: { width: 360, height: 740 },
    locale: 'tr-TR',
    timezoneId: 'Europe/Istanbul',
    trace: 'retain-on-failure',
    // PWA service worker'ı (WEB-057) yalnız `e2e/pwa.spec.ts`'te açık: öteki testlerde gezinme isteklerini araya
    // girmeden tarayıcı yapsın (çerez başlığı, istek yönlendirmesi).
    serviceWorkers: 'block',
  },
  projects: [{ name: 'chromium' }],
  webServer: [webServer, previewOffServer, longNamesApi, longNamesServer],
});
