/**
 * İçerik Güvenlik Politikası (teknik rapor §4.3, §8.9 madde 11: `unsafe-inline` yok, `frame-ancestors 'none'`).
 * Her istekte yeni nonce (proxy.ts); Next.js render sırasında istek başlığındaki CSP'den nonce'u okuyup kendi
 * script'lerine ekler. Bu yüzden HTML sayfaları dinamik render edilir (statik HTML'de nonce olamaz).
 * Dış kaynak (nesne depolama, public medya, analitik) burada, adıyla eklenir.
 */
export function createNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes));
}

/**
 * Tarayıcının doğrudan eriştiği dış origin'ler (CSP'ye adıyla girer). Yalnız şema + host + port kabul edilir (yol,
 * sorgu, kimlik bilgisi yok); üretimde yalnız https. Boş → `undefined`. Geçersiz değer açılışta hata verir (sessizce
 * yok sayılmaz; `instrumentation.ts`, `env.ts`). Hata iletisi yalnız değişken adını taşır.
 */
export function parseOrigin(
  name: string,
  value: string | undefined,
  { dev = false }: { dev?: boolean } = {},
): string | undefined {
  if (!value) return undefined;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`env: ${name} geçerli bir origin olmalı`);
  }
  const protocols = dev ? ['https:', 'http:'] : ['https:'];
  if (
    !protocols.includes(url.protocol) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    (url.pathname !== '/' && url.pathname !== '') ||
    value.replace(/\/$/, '') !== url.origin
  ) {
    throw new Error(`env: ${name} yalnız şema + host (+ port) olmalı`);
  }
  return url.origin;
}

/**
 * Nesne depolamanın tarayıcıdan erişilen origin'i (`KORO_STORAGE_ORIGIN`; Go `S3_PRESIGN_ENDPOINT` ile aynı host).
 * Dosya yüklemede tarayıcı Go'nun imzaladığı adrese doğrudan `PUT` eder (backend 04 §1.14; Go dosyayı hiç almaz):
 * bu origin `connect-src`'ye girmezse CSP yüklemeyi engeller. Boş → yükleme yapılamaz.
 */
export const parseStorageOrigin = (value: string | undefined, opts?: { dev?: boolean }) =>
  parseOrigin('KORO_STORAGE_ORIGIN', value, opts);

/**
 * Public medyanın origin'i (`KORO_PUBLIC_MEDIA_ORIGIN`; Go `S3_PUBLIC_BASE_URL` bununla başlar, koro-infra OPS-011).
 * Kalıcı, önbelleklenebilir logo/kapak adresleri (`logo_public_url`, `cover_public_url`; BE-120) buradan yüklenir:
 * `img-src`'ye eklenir. Boş → public görsel gösterilmez (`features/public/media.ts`).
 */
export const parsePublicMediaOrigin = (value: string | undefined, opts?: { dev?: boolean }) =>
  parseOrigin('KORO_PUBLIC_MEDIA_ORIGIN', value, opts);

export function buildCsp(
  nonce: string,
  {
    dev = false,
    storageOrigin,
    publicMediaOrigin,
  }: { dev?: boolean; storageOrigin?: string; publicMediaOrigin?: string } = {},
): string {
  const directives: Record<string, string[]> = {
    'default-src': ["'self'"],
    // 'strict-dynamic': nonce'lu script'in yüklediği script'ler de güvenilir; 'self' eski tarayıcılar için.
    // Geliştirmede React hata yığınları için 'unsafe-eval' gerekir (üretimde yok).
    'script-src': [
      "'self'",
      `'nonce-${nonce}'`,
      "'strict-dynamic'",
      ...(dev ? ["'unsafe-eval'"] : []),
    ],
    'style-src': ["'self'", `'nonce-${nonce}'`],
    // Public medya (kalıcı logo/kapak adresleri, `parsePublicMediaOrigin`). İmzalı kısa ömürlü adresler hiç çizilmez.
    'img-src': ["'self'", 'blob:', 'data:', ...(publicMediaOrigin ? [publicMediaOrigin] : [])],
    'font-src': ["'self'"],
    // Aynı origin: /api (Go) ve realtime WebSocket ('self' ws/wss'yi de kapsar). Nesne depolama: imzalı
    // adrese doğrudan yükleme (`parseStorageOrigin`).
    'connect-src': ["'self'", ...(storageOrigin ? [storageOrigin] : [])],
    // PWA (WEB-057): service worker yalnız aynı origin'den (`/sw.js`); `worker-src` yoksa `script-src`'ye düşer ve
    // `'strict-dynamic'` orada `'self'`'i geçersiz kılar. Manifest de yalnız aynı origin'den (`/pwa/…`).
    'worker-src': ["'self'"],
    'manifest-src': ["'self'"],
    'object-src': ["'none'"],
    // Uygulama ve kitaplıkları `<base>` kullanmaz (WEB-223).
    'base-uri': ["'none'"],
    'form-action': ["'self'"],
    'frame-ancestors': ["'none'"],
  };
  const parts = Object.entries(directives).map(([k, v]) => `${k} ${v.join(' ')}`);
  if (!dev) parts.push('upgrade-insecure-requests');
  return parts.join('; ');
}

/** Tüm yanıtlara eklenen sabit güvenlik başlıkları (next.config.ts `headers()`). */
export const securityHeaders: { key: string; value: string }[] = [
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
  {
    key: 'Permissions-Policy',
    value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()',
  },
];
