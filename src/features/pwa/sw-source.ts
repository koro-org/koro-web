import { createHash } from 'node:crypto';

/**
 * Service worker'ın kaynağı (WEB-057). Derleyiciden geçmeyen düz JavaScript (tarayıcıya olduğu gibi gider): Next'in
 * paketlerine ve bir PWA kütüphanesine bağlı değil; birim testi aynı metni `node:vm`'de çalıştırır
 * (`sw-source.test.ts`), uçtan uca test üretim derlemesinde (`e2e/pwa.spec.ts`).
 *
 * İlke — **yalnız statik kabuk önbelleğe girer:**
 * - Kurulum: `precache` listesi (çevrimdışı sayfaları, manifestler, simgeler; `files.ts` `PRECACHE_PATHS`) çerezsiz
 *   (`credentials: 'omit'`) ve HTTP önbelleğini atlayarak (`cache: 'reload'`) indirilir.
 * - Gezinme (HTML): her zaman ağdan (navigation preload yok: `/api/*` gezinmesi Go'ya ikinci istek olurdu), **hiç
 *   saklanmaz** (sayfalar kişisel veri ve istek başına CSP nonce'u taşır).
 *   Ağ hatasında (yalnız bağlantı yokken; 4xx/5xx olduğu gibi geçer) dilin çevrimdışı sayfası.
 * - Önbellekteki yollar: önce önbellek. Başka hiçbir isteğe dokunulmaz: `/api/*` (Go; oturum çerezi, kişisel veri),
 *   GET dışı istekler, başka origin, `/_next/*` (tarayıcının HTTP önbelleği zaten değişmez dosya olarak tutar).
 * - Sürüm: önbellek adı `koro-shell-<sürüm>`; sürüm kabuk içeriğinin özeti (`shellVersion`): içerik değişince
 *   service worker'ın baytı değişir → tarayıcı günceller → etkinleşince eski `koro-shell-*` önbellekleri silinir.
 *   Başka adlı önbelleğe dokunulmaz.
 * - Push (WEB-058, BE-173): işleyici yer tutucu; abonelik ve izin istemi yok (abonelik olmadan push olayı gelmez).
 */

export type ServiceWorkerConfig = {
  version: string;
  precache: readonly string[];
  /** Dil → çevrimdışı sayfası yolu. */
  offline: Readonly<Record<string, string>>;
  defaultLocale: string;
};

/** Kabuğun içeriğinden kısa sürüm özeti: aynı içerik → aynı sürüm (gereksiz güncelleme yok). */
export function shellVersion(parts: readonly string[]): string {
  const hash = createHash('sha256');
  for (const part of parts) hash.update(part).update('\0');
  return hash.digest('hex').slice(0, 16);
}

export const CACHE_PREFIX = 'koro-shell-';

/** Betiğin kendi CSP'si (`/sw.js` yanıtı): yalnız aynı origin'e istek, betik içe aktarımı (`importScripts`) yok. */
export const SERVICE_WORKER_CSP =
  "default-src 'self'; script-src 'none'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'";

const BODY = String.raw`
const CACHE = CACHE_PREFIX + CONFIG.version;
const PRECACHE = new Set(CONFIG.precache);

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) =>
        cache.addAll(
          CONFIG.precache.map((path) => new Request(path, { credentials: 'omit', cache: 'reload' })),
        ),
      )
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(
        names
          .filter((name) => name.startsWith(CACHE_PREFIX) && name !== CACHE)
          .map((name) => caches.delete(name)),
      );
      await self.clients.claim();
    })(),
  );
});

function offlinePathFor(pathname) {
  for (const locale of Object.keys(CONFIG.offline)) {
    if (locale === CONFIG.defaultLocale) continue;
    if (pathname === '/' + locale || pathname.startsWith('/' + locale + '/')) return CONFIG.offline[locale];
  }
  return CONFIG.offline[CONFIG.defaultLocale];
}

async function fromCache(path) {
  const cache = await caches.open(CACHE);
  return cache.match(path);
}

async function navigate(request, url) {
  try {
    return await fetch(request);
  } catch (error) {
    const offline = await fromCache(offlinePathFor(url.pathname));
    if (offline) return offline;
    throw error;
  }
}

async function fromShell(request, url) {
  return (await fromCache(url.pathname)) || fetch(request);
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname === '/api' || url.pathname.startsWith('/api/')) return;
  if (request.mode === 'navigate') {
    event.respondWith(navigate(request, url));
    return;
  }
  if (PRECACHE.has(url.pathname) && url.search === '') {
    event.respondWith(fromShell(request, url));
  }
});

// Push (WEB-058, BE-173): bildirim gösterimi ve tıklama işleyicisi buraya gelecek. Bu sürümde abonelik ve izin
// istemi yok; işleyici bilerek boş.
self.addEventListener('push', () => {});
`;

export function buildServiceWorker(config: ServiceWorkerConfig): string {
  return [
    '/* Koro service worker (WEB-057). Üretilmiş dosya: kaynak src/features/pwa/sw-source.ts */',
    "'use strict';",
    `const CONFIG = ${JSON.stringify(config)};`,
    `const CACHE_PREFIX = ${JSON.stringify(CACHE_PREFIX)};`,
    BODY.trim(),
    '',
  ].join('\n');
}
