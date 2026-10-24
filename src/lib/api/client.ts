/**
 * Tarayıcı istemcisi: **aynı origin** `/api/...` (Traefik `/api/*` → Go; teknik rapor §2.2). CORS yok;
 * oturum cookie'sini tarayıcı kendisi gönderir (`credentials: 'same-origin'`), JS cookie'yi göremez (HttpOnly).
 * Orval'ın ürettiği TanStack Query hook'ları bu fonksiyonu çağırır (orval.config.ts → mutator).
 * Sunucu tarafında kullanma: orada `lib/api/server.ts`.
 */
import { type ApiError, toApiResponse } from './http';

export { ApiError, type Problem } from './http';

/**
 * Orval üretilen hook'larda hata tipi: istemci 2xx dışını `ApiError` olarak fırlatır.
 * (Orval bu tanımı dosya metninde `export type ErrorType` olarak arar; yeniden dışa aktarma yetmez.)
 */
export type ErrorType<_Error> = ApiError;

/** Orval üretilen fonksiyonlarda istek gövdesi tipi. */
export type BodyType<BodyData> = BodyData;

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
  const response = await fetch(url, { ...init, headers, credentials: 'same-origin' });
  return toApiResponse<T>(response);
};

export default apiClient;
