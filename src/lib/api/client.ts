/**
 * Tarayıcı istemcisi: **aynı origin** `/api/...` (Traefik `/api/*` → Go; teknik rapor §2.2). CORS yok;
 * oturum cookie'sini tarayıcı kendisi gönderir (`credentials: 'same-origin'`), JS cookie'yi göremez (HttpOnly).
 * Orval'ın ürettiği TanStack Query hook'ları bu fonksiyonu çağırır (orval.config.ts → mutator).
 * Sunucu tarafında kullanma: orada `lib/api/server.ts`.
 */
import { type ApiError, toApiResponse } from './http';
import { sessionAlive } from './session-alive';

export { ApiError, type Problem } from './http';

/**
 * Orval üretilen hook'larda hata tipi: istemci 2xx dışını `ApiError` olarak fırlatır.
 * (Orval bu tanımı dosya metninde `export type ErrorType` olarak arar; yeniden dışa aktarma yetmez.)
 */
export type ErrorType<_Error> = ApiError;

/** Orval üretilen fonksiyonlarda istek gövdesi tipi. */
export type BodyType<BodyData> = BodyData;

/** Kendiliğinden yinelenebilen istek: yalnız okuma. */
const isRead = (method = 'GET') => ['GET', 'HEAD'].includes(method.toUpperCase());

/**
 * Okuma 401 alırsa oturum bir kez denetlenir (`sessionAlive`, WEB-208); açıksa okuma bir kez yinelenir. Yazma isteği
 * kendiliğinden yinelenmez: 401'i çağırana gider.
 */
export const apiClient = async <T>(url: string, init: RequestInit = {}): Promise<T> => {
  if (!url.startsWith('/') || url.startsWith('//')) {
    throw new Error('apiClient: yalnız aynı origin göreli yol kabul edilir');
  }
  const headers = new Headers(init.headers);
  headers.set('Accept', 'application/json, application/problem+json');
  headers.set('X-Koro-Client', 'web');
  if (!headers.has('Accept-Language') && typeof document !== 'undefined') {
    headers.set('Accept-Language', document.documentElement.lang || 'tr');
  }
  const send = () => fetch(url, { ...init, headers, credentials: 'same-origin' });
  let response = await send();
  if (response.status === 401 && isRead(init.method) && (await sessionAlive())) {
    response = await send();
  }
  return toApiResponse<T>(response);
};

export default apiClient;
