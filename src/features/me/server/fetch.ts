import 'server-only';

import { getLocale } from 'next-intl/server';

import { redirect } from '@/i18n/navigation';
import { etagOf } from '@/lib/api/etag';
import { okData } from '@/lib/api/http';
import { ApiError, serverFetch } from '@/lib/api/server';
import { LOGIN_PATH } from '@/lib/routes';

type OrvalResponse = { status: number; data: unknown; headers?: Headers };
type Success<R extends OrvalResponse> = Extract<R, { status: 200 | 201 | 202 | 204 }>['data'];

/**
 * Oturumlu sunucu okuması (`serverFetch`: cookie iletilir, `no-store`; "use cache" yok, kişisel veri istekler arası
 * saklanmaz). `R` Orval'ın yanıt birliğidir (`getMeResponse` …), yol üretilen `get…Url()` yardımcısından. Oturum
 * geçersizse (401) giriş sayfasına yönlendirir; `missing` (HTTP durumu ya da Go sorun kodu, ör. `404`,
 * `'students.verification_required'`) `null` döner, diğer hatalar sayfanın hata sınırına (`(app)/error.tsx`) düşer.
 * Kod, durumdan daha dar seçimdir: "öğrenci doğrulaması yok" 403'ü başka bir 403'le karışmaz (WEB-004).
 */
type Missing = readonly (number | string)[];

async function readMine<R extends OrvalResponse>(
  path: string,
  missing: Missing,
): Promise<R | null> {
  try {
    const response = await serverFetch<R>(path);
    okData(response);
    return response;
  } catch (error) {
    if (error instanceof ApiError) {
      if (error.status === 401) redirect({ href: LOGIN_PATH, locale: await getLocale() });
      if (missing.includes(error.status) || (error.code && missing.includes(error.code))) {
        return null;
      }
    }
    throw error;
  }
}

export async function fetchMine<R extends OrvalResponse>(path: string): Promise<Success<R>>;
export async function fetchMine<R extends OrvalResponse>(
  path: string,
  options: { missing: Missing },
): Promise<Success<R> | null>;
export async function fetchMine<R extends OrvalResponse>(
  path: string,
  { missing = [] }: { missing?: Missing } = {},
): Promise<Success<R> | null> {
  const response = await readMine<R>(path, missing);
  return response ? (okData(response) as Success<R>) : null;
}

/**
 * Sürümlü kaynağın okuması (WEB-010): gövde + Go'nun `ETag`'i (güncelleme `If-Match`'i; `useEtagVersion`). Kurallar
 * `fetchMine` ile aynı. ETag opaktır; yalnız forma taşınır.
 */
export type Versioned<T> = { data: T; etag?: string };

export async function fetchMineVersioned<R extends OrvalResponse>(
  path: string,
): Promise<Versioned<Success<R>>>;
export async function fetchMineVersioned<R extends OrvalResponse>(
  path: string,
  options: { missing: Missing },
): Promise<Versioned<Success<R>> | null>;
export async function fetchMineVersioned<R extends OrvalResponse>(
  path: string,
  { missing = [] }: { missing?: Missing } = {},
): Promise<Versioned<Success<R>> | null> {
  const response = await readMine<R>(path, missing);
  if (!response) return null;
  return { data: okData(response) as Success<R>, etag: etagOf(response) };
}
