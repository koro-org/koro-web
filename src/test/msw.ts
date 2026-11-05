import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll } from 'vitest';

import type { Problem } from '@/lib/api/http';

import { quietLive } from './live';

/**
 * Testlerde API taklidi (MSW, teknik rapor §4.1). Başarılı yanıtlar Orval'ın ürettiği işleyicilerden
 * (`@/lib/api/generated/endpoints/<etiket>/<etiket>.msw.ts`); hata yanıtları `problem()` ile RFC 9457 biçiminde.
 * Bu modülü içe aktaran test dosyası sunucuyu kendi yaşam döngüsüne bağlar; işlenmeyen istek testi kırar. Konuşma
 * sinyali WebSocket'leri varsayılan olarak sessizce kabul edilir (`test/live.ts`).
 */
export const server = setupServer(...quietLive);

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';

/**
 * `path` için RFC 9457 hata yanıtı (`code`, `status`, isteğe bağlı `errors[]`); `headers` ek yanıt başlıkları (ör. 429'un
 * `Retry-After`'ı, WEB-067).
 */
export function problem(
  method: Method,
  path: string,
  body: Pick<Problem, 'code' | 'status'> & Partial<Problem>,
  { headers }: { headers?: Record<string, string> } = {},
) {
  return http[method](`*${path}`, () =>
    HttpResponse.json(
      { type: `urn:koro:problem:${body.code}`, title: body.code, ...body },
      {
        status: body.status,
        headers: { 'Content-Type': 'application/problem+json', ...headers },
      },
    ),
  );
}

/** İstek gövdelerini (JSON) sırayla toplayan yardımcı; Orval işleyicisinin `overrideResponse` işleviyle kullanılır. */
export function recorder() {
  const bodies: unknown[] = [];
  return {
    bodies,
    async record({ request }: { request: Request }) {
      bodies.push(await request.clone().json());
    },
  };
}

/**
 * `POST path` → 201 (yeni kayıt). Orval'ın ürettiği işleyici yanıt durumu olarak sözleşmedeki **ilk** başarılı yanıtı
 * kullanır: bir uç hem 200 (var olan kayıt) hem 201 (yeni kayıt) döndürüyorsa (ör. şikâyet uçları, BE-169) üretilen
 * işleyici 200 verir. "Yeni" yolunu sınayan test bunu kullanır; gövde yanıt değerinden ya da işlevden.
 */
export function created<T extends object>(
  path: string,
  resolve: T | ((info: { request: Request; params: Record<string, unknown> }) => T | Promise<T>),
) {
  return http.post(`*${path}`, async (info) =>
    HttpResponse.json(typeof resolve === 'function' ? await resolve(info) : resolve, {
      status: 201,
    }),
  );
}
