import 'server-only';

import { createHash } from 'node:crypto';

import { headers as nextHeaders } from 'next/headers';

import { stripDocumentMark } from '../html-limited-bots';
import { readSessionCookie, SESSION_COOKIE } from '../session';
import { serverEnv } from '../env';
import { toApiResponse } from './http';

export { ApiError, type Problem } from './http';

/**
 * Sunucu istemcisi (Server Component, Route Handler, Server Action). Go'yu **iç ağdan** çağırır
 * (`KORO_API_INTERNAL_URL`, ör. `http://koro-api:8080`; teknik rapor §2.2). Tarayıcıya hiç gitmez.
 *
 * - Gelen istekteki yalnız `__Host-koro_session` cookie'si iletilir; diğer cookie'ler iletilmez.
 * - Kimlikli istekler **önbelleğe alınmaz** (`cache: 'no-store'`); kişisel veri "use cache"e girmez.
 *   Public sayfalar için cookie'siz `publicFetch` kullanılır ("use cache" + tag ile önbelleklenebilir).
 * - İstemci IP'si (`X-Forwarded-For`; Go yalnız TRUSTED_PROXIES'ten gelene güvenir), `User-Agent`,
 *   `Accept-Language` ve `X-Request-ID` taşınır; böylece Go'daki hız sınırı ve denetim kaydı gerçek istemciyi görür.
 * - Yetki kararı burada verilmez; 401/403 Go'dan `ApiError` olarak gelir.
 * - `X-Koro-Web-Key` (BE-119) yalnız `publicFetch`'in GET/HEAD isteklerinde ve yalnız `KORO_API_WEB_KEY` tanımlıysa
 *   eklenir (`withWebKey`); `serverFetch` ve `anonymousFetch` asla göndermez, çağıranın verdiği başlık her zaman silinir.
 */

/** BE-119 başlığı: Go bunu yalnız GET/HEAD, Cookie/Authorization/X-Forwarded-For'suz istekte kova seçimi sayar. */
export const WEB_KEY_HEADER = 'X-Koro-Web-Key';

/** Gelen istekten Go'ya taşınan başlıklar (küçük harf). Cookie ayrıca ve yalnız oturum için eklenir. */
const FORWARDED = ['accept-language', 'user-agent', 'x-forwarded-for', 'x-request-id'] as const;

type HeaderSource = Pick<Headers, 'get'>;

/** Go'ya gidecek başlıkları gelen istekten kurar (saf fonksiyon; birim testli). */
export function buildForwardHeaders(
  incoming: HeaderSource | null,
  init?: HeadersInit,
  { withSession }: { withSession: boolean } = { withSession: true },
): Headers {
  const out = new Headers(init);
  // Çağıranın verdiği Cookie/Authorization asla geçmez: kimlik yalnız gelen istekten türetilir.
  out.delete('cookie');
  out.delete('authorization');
  // Web anahtarı yalnız `withWebKey` ile, yalnız cookie'siz public okumaya eklenir.
  out.delete(WEB_KEY_HEADER);
  out.set('Accept', 'application/json, application/problem+json');
  out.set('X-Koro-Client', 'web');
  if (incoming) {
    for (const name of FORWARDED) {
      const raw = incoming.get(name);
      // Proxy'nin belge işareti (WEB-185) Go'ya gitmez: denetim kaydı ve hız sınırı gerçek User-Agent'ı görür.
      const value = raw && name === 'user-agent' ? stripDocumentMark(raw) : raw;
      if (value && !out.has(name)) out.set(name, value);
    }
    if (withSession) {
      const session = readSessionCookie(incoming.get('cookie'));
      if (session) out.set('Cookie', `${SESSION_COOKIE}=${session}`);
    }
  }
  return out;
}

/**
 * Public okumaya web anahtarını ekler (saf; birim testli): yalnız anahtar varsa, yöntem GET/HEAD ise ve başlıklarda
 * kimlik ya da istemci IP'si yoksa (Go aynı koşulu arar; sağlanmazsa anahtarı yok sayar).
 */
export function withWebKey(headers: Headers, method: string | undefined, key: string | undefined) {
  const safe = ['GET', 'HEAD'].includes((method ?? 'GET').toUpperCase());
  const anonymous = !['cookie', 'authorization', 'x-forwarded-for', 'x-real-ip', 'forwarded'].some(
    (name) => headers.has(name),
  );
  if (key && safe && anonymous) headers.set(WEB_KEY_HEADER, key);
  return headers;
}

/** Göreli API yolunu iç adrese çözer; başka origin'e (ör. `//evil`, `http://…`) çıkışı engeller. */
export function resolveApiUrl(path: string, baseUrl: string): URL {
  if (!path.startsWith('/') || path.startsWith('//') || path.includes('\\')) {
    throw new Error('server api: yalnız göreli yol kabul edilir');
  }
  const base = new URL(baseUrl);
  const url = new URL(base.pathname.replace(/\/$/, '') + path, base.origin);
  if (url.origin !== base.origin) throw new Error('server api: origin dışına çıkış');
  return url;
}

type FetchOptions = RequestInit & { baseUrl?: string; fetchImpl?: typeof fetch };

/**
 * `session`: oturum cookie'si + istemci başlıkları, önbelleksiz; `public`: cookie'siz, istekten bağımsız, web anahtarlı;
 * `anonymous`: cookie'siz ama istemci başlıklı (IP, UA, istek kimliği), web anahtarsız, önbelleksiz.
 */
type Mode = 'session' | 'public' | 'anonymous';

async function send<T>(
  path: string,
  incoming: HeaderSource | null,
  { baseUrl, fetchImpl = fetch, ...init }: FetchOptions,
  mode: Mode,
): Promise<T> {
  const url = resolveApiUrl(path, baseUrl ?? serverEnv().KORO_API_INTERNAL_URL);
  const headers = buildForwardHeaders(incoming, init.headers, { withSession: mode === 'session' });
  if (mode === 'public') withWebKey(headers, init.method, serverEnv().KORO_API_WEB_KEY);
  const response = await fetchImpl(url, {
    ...init,
    headers,
    redirect: 'manual',
    ...(mode === 'public' ? {} : { cache: 'no-store' as const }),
  });
  return toApiResponse<T>(response);
}

/**
 * Kimlikli sunucu çağrısı: gelen isteğin oturum cookie'sini Go'ya iletir. `T` Orval'ın ürettiği yanıt
 * tipidir (`{ data, status, headers }`); yol için üretilen `get…Url()` yardımcılarını kullan.
 */
export async function serverFetch<T>(path: string, init: FetchOptions = {}): Promise<T> {
  return send<T>(path, await nextHeaders(), init, 'session');
}

/**
 * Cookie'siz sunucu çağrısı (public, kişisel veri içermeyen uçlar: kulüp, etkinlik, şirket sayfaları).
 * İstek başlıklarına bağlı olmadığı için "use cache" içinde güvenle çağrılabilir. GET/HEAD'de `X-Koro-Web-Key`
 * taşır (anahtar tanımlıysa; BE-119): Go bu okumaları web'in IP'si yerine ayrı `web_internal` kovasında sayar.
 */
export async function publicFetch<T>(path: string, init: FetchOptions = {}): Promise<T> {
  return send<T>(path, null, init, 'public');
}

/**
 * Cookie'siz, istemciye bağlı sunucu çağrısı: kimliği yoldaki belirteç olan public uçlar (abonelikten çıkma bağlantısı,
 * WEB-037). Oturum cookie'si iletilmez (Go bu uçlarda yok sayar; veri en aza), istemci IP'si/UA/istek kimliği iletilir
 * (Go'nun IP başına hız sınırı ve denetim kaydı gerçek istemciyi, ör. posta sağlayıcısını görür, bütün çağrılar web'in
 * tek IP kovasına düşmez), web anahtarı eklenmez (o kova önbelleklenebilir public okumalar içindir), önbelleğe alınmaz.
 */
export async function anonymousFetch<T>(path: string, init: FetchOptions = {}): Promise<T> {
  return send<T>(path, await nextHeaders(), init, 'anonymous');
}

/** Gelen istek başlıklarında oturum cookie'si var mı (saf; birim testli). */
export function carriesSession(incoming: HeaderSource | null): boolean {
  return Boolean(readSessionCookie(incoming?.get('cookie')));
}

/**
 * **İyimser** oturum ipucu (proxy.ts ile aynı ilke): cookie var mı. Geçerliliğine Go karar verir; bu yalnız public
 * sayfada "giriş bağlantısı mı, eylem düğmesi mi" seçimi içindir. İstek başlığı okuduğu için "use cache" içinde
 * çağrılamaz (çağıran bileşen önbellek dışındaki `<Suspense>` deliğidir).
 */
export async function hasSessionCookie(): Promise<boolean> {
  return carriesSession(await nextHeaders());
}

/**
 * Gelen isteğin oturum çerezinin kısa, geri çevrilemez izi; çerez yoksa `undefined`. Yalnız "aynı çerez mi" sorusu için
 * (401'den sonra oturum denetimi, `features/auth/server/session-check.ts`, WEB-208): kimlik yerine geçmez.
 */
export async function sessionCookieTrace(): Promise<string | undefined> {
  const session = readSessionCookie((await nextHeaders()).get('cookie'));
  if (!session) return undefined;
  return createHash('sha256')
    .update(`koro-web/oturum-denetimi:${session}`)
    .digest('base64url')
    .slice(0, 12);
}
