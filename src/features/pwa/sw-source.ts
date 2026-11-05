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
 * - Push (WEB-058, BE-173): abonelik ve izin istemi sayfada (`features/web-push`; yalnız kullanıcı eylemiyle), burada
 *   yalnız gösterim. Yük `{title, body?, tag, data: {link?, …}}`; bildirim **yalnız düz metin** (başlık/gövde kırpılır,
 *   HTML yorumlanmaz), `data`'dan yalnız doğrulanmış `link` saklanır (kimlikler, `kind`, `delivery_id` bildirime
 *   girmez). Yük okunamazsa da bildirim gösterilir (`userVisibleOnly`): sabit başlık. Tıklama: `link` yalnız aynı
 *   origin'de göreli yol olabilir (`/` ile başlar; `//`, `\`, kontrol karakteri, `/api/*` yok; çözülen adresin origin'i
 *   service worker'ınkiyle aynı) → açık pencere o adrese götürülür ya da yeni pencere açılır; geçersiz/eksik bağlantı →
 *   bildirimler sayfası. Go'nun uygulama yolu (`/me/registrations/<id>` …) proxy'de Türkçe rotaya yönlenir
 *   (`appLinkRedirect`).
 */

export type ServiceWorkerConfig = {
  version: string;
  precache: readonly string[];
  /** Dil → çevrimdışı sayfası yolu. */
  offline: Readonly<Record<string, string>>;
  defaultLocale: string;
  push: {
    /** Yük okunamazsa başlık (varsayılan dilde uygulama adı). */
    title: string;
    icon: string;
    /** Bağlantısız ya da geçersiz bağlantılı bildirimin açtığı yol. */
    fallbackPath: string;
  };
};

/** Bildirim metni sınırları (Go'nun şablon metinleri bunların çok altında; kırpma yalnız savunma). */
export const PUSH_TITLE_MAX = 120;
export const PUSH_BODY_MAX = 500;
export const PUSH_TAG_MAX = 64;
export const PUSH_LINK_MAX = 512;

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

const PUSH = CONFIG.push;

function plainText(value, max) {
  if (typeof value !== 'string') return undefined;
  const text = value.trim();
  return text ? text.slice(0, max) : undefined;
}

// Aynı origin'de göreli yol; değilse undefined (açık yönlendirme yok).
function appPath(link) {
  if (typeof link !== 'string' || link.length === 0 || link.length > PUSH_LINK_MAX) return undefined;
  if (link[0] !== '/' || link[1] === '/' || /[\\\u0000-\u001f\u007f]/.test(link)) return undefined;
  let url;
  try {
    url = new URL(link, self.location.origin);
  } catch (error) {
    return undefined;
  }
  if (url.origin !== self.location.origin) return undefined;
  if (url.pathname === '/api' || url.pathname.startsWith('/api/')) return undefined;
  return url.pathname + url.search;
}

function pushMessage(data) {
  let payload;
  try {
    payload = data ? data.json() : undefined;
  } catch (error) {
    payload = undefined;
  }
  const p = payload && typeof payload === 'object' ? payload : {};
  const d = p.data && typeof p.data === 'object' ? p.data : {};
  const options = { icon: PUSH.icon, data: {} };
  const body = plainText(p.body, PUSH_BODY_MAX);
  if (body) options.body = body;
  const tag = plainText(p.tag, PUSH_TAG_MAX);
  if (tag) options.tag = tag;
  const link = appPath(d.link);
  if (link) options.data.link = link;
  return { title: plainText(p.title, PUSH_TITLE_MAX) || PUSH.title, options };
}

self.addEventListener('push', (event) => {
  const message = pushMessage(event.data);
  event.waitUntil(self.registration.showNotification(message.title, message.options));
});

async function openApp(href) {
  const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  for (const client of windows) {
    if (new URL(client.url).origin !== self.location.origin) continue;
    try {
      const focused = await client.focus();
      if (focused && typeof focused.navigate === 'function' && (await focused.navigate(href))) return;
    } catch (error) {
      // Denetlenmeyen pencere yönlendirilemez: yeni pencere açılır.
    }
    break;
  }
  await self.clients.openWindow(href);
}

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification.data;
  const path = (data && appPath(data.link)) || PUSH.fallbackPath;
  event.waitUntil(openApp(new URL(path, self.location.origin).href));
});
`;

export function buildServiceWorker(config: ServiceWorkerConfig): string {
  return [
    '/* Koro service worker (WEB-057). Üretilmiş dosya: kaynak src/features/pwa/sw-source.ts */',
    "'use strict';",
    `const CONFIG = ${JSON.stringify(config)};`,
    `const CACHE_PREFIX = ${JSON.stringify(CACHE_PREFIX)};`,
    `const PUSH_TITLE_MAX = ${PUSH_TITLE_MAX};`,
    `const PUSH_BODY_MAX = ${PUSH_BODY_MAX};`,
    `const PUSH_TAG_MAX = ${PUSH_TAG_MAX};`,
    `const PUSH_LINK_MAX = ${PUSH_LINK_MAX};`,
    BODY.trim(),
    '',
  ].join('\n');
}
