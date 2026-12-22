import { type Locale, routing } from '../../i18n/routing';

/**
 * PWA dosyalarının tek tablosu (WEB-057). Hepsi `/pwa/<ad>` altında tek route handler'dan (`app/pwa/[file]/route.ts`)
 * gelir: `public/` yok (standalone imajı yalnız `.next/static`'i kopyalar), dosyalar derlemede üretilir. Adlarda nokta
 * olduğu için proxy (dil, oturum yönlendirmesi, sayfa CSP'si) bu yollara uygulanmaz (`src/proxy.ts` matcher).
 * Service worker kapsamı `/` olsun diye `/sw.js`'tedir (`app/sw.js/route.ts`).
 *
 * Bu modül next.config ve istemci bileşeni tarafından da okunur: yalnız saf veri, sunucu bağımlılığı yok.
 */
export const PWA_PREFIX = '/pwa';
export const SERVICE_WORKER_PATH = '/sw.js';

export type IconPurpose = 'any' | 'maskable';
export type IconFile = { kind: 'icon'; size: number; purpose: IconPurpose };
export type PwaFile =
  IconFile | { kind: 'manifest'; locale: Locale } | { kind: 'offline'; locale: Locale };

/** Simge seti: 192/512 `any` (yuvarlak köşe, saydam kenar) + `maskable` (tam dolgu, güvenli bölge %80) + Apple 180. */
export const ICON_FILES = {
  'icon-192.png': { kind: 'icon', size: 192, purpose: 'any' },
  'icon-512.png': { kind: 'icon', size: 512, purpose: 'any' },
  'maskable-192.png': { kind: 'icon', size: 192, purpose: 'maskable' },
  'maskable-512.png': { kind: 'icon', size: 512, purpose: 'maskable' },
  // iOS köşeleri kendisi yuvarlar ve saydamlığı siyaha boyar: tam dolgu (maskable çizimi) gerekir.
  'apple-touch-icon.png': { kind: 'icon', size: 180, purpose: 'maskable' },
} as const satisfies Record<string, IconFile>;

/** Sayfaların `<link rel="icon">`'u ve `/favicon.ico` aynı simge. */
export const SITE_ICON_FILE = 'icon-192.png' satisfies keyof typeof ICON_FILES;

export const manifestFileName = (locale: Locale) => `manifest.${locale}.webmanifest`;
export const offlineFileName = (locale: Locale) => `offline.${locale}.html`;

export const PWA_FILES: Readonly<Record<string, PwaFile>> = {
  ...ICON_FILES,
  ...Object.fromEntries(
    routing.locales.flatMap((locale) => [
      [manifestFileName(locale), { kind: 'manifest', locale }],
      [offlineFileName(locale), { kind: 'offline', locale }],
    ]),
  ),
};

export const pwaPath = (name: string) => `${PWA_PREFIX}/${name}`;
export const manifestPath = (locale: Locale) => pwaPath(manifestFileName(locale));
export const offlinePath = (locale: Locale) => pwaPath(offlineFileName(locale));
export const APPLE_TOUCH_ICON_PATH = pwaPath('apple-touch-icon.png');

/**
 * Service worker'ın kurulumda önbelleğe aldığı yolların **tamamı**: çevrimdışı sayfaları, manifestler, simgeler.
 * Kişisel veri, HTML sayfası, `/api/*` yanıtı bu listeye giremez (`sw-source.test.ts`).
 */
export const PRECACHE_PATHS: readonly string[] = Object.keys(PWA_FILES).map(pwaPath);
