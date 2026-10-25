import 'server-only';

import { headers as nextHeaders } from 'next/headers';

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
 */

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
  out.set('Accept', 'application/json, application/problem+json');
  out.set('X-Koro-Client', 'web');
  if (incoming) {
    for (const name of FORWARDED) {
      const value = incoming.get(name);
      if (value && !out.has(name)) out.set(name, value);
    }
    if (withSession) {
      const session = readSessionCookie(incoming.get('cookie'));
      if (session) out.set('Cookie', `${SESSION_COOKIE}=${session}`);
    }
  }
  return out;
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

async function send<T>(
  path: string,
  incoming: HeaderSource | null,
  { baseUrl, fetchImpl = fetch, ...init }: FetchOptions,
  withSession: boolean,
): Promise<T> {
  const url = resolveApiUrl(path, baseUrl ?? serverEnv().KORO_API_INTERNAL_URL);
  const headers = buildForwardHeaders(incoming, init.headers, { withSession });
  const response = await fetchImpl(url, {
    ...init,
    headers,
    redirect: 'manual',
    ...(withSession ? { cache: 'no-store' as const } : {}),
  });
  return toApiResponse<T>(response);
}

/**
 * Kimlikli sunucu çağrısı: gelen isteğin oturum cookie'sini Go'ya iletir. `T` Orval'ın ürettiği yanıt
 * tipidir (`{ data, status, headers }`); yol için üretilen `get…Url()` yardımcılarını kullan.
 */
export async function serverFetch<T>(path: string, init: FetchOptions = {}): Promise<T> {
  return send<T>(path, await nextHeaders(), init, true);
}

/**
 * Cookie'siz sunucu çağrısı (public, kişisel veri içermeyen uçlar: kulüp, etkinlik, şirket sayfaları).
 * İstek başlıklarına bağlı olmadığı için "use cache" içinde güvenle çağrılabilir.
 */
export async function publicFetch<T>(path: string, init: FetchOptions = {}): Promise<T> {
  return send<T>(path, null, init, false);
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
