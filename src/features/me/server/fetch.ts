import 'server-only';

import { getLocale } from 'next-intl/server';

import { redirect } from '@/i18n/navigation';
import { okData } from '@/lib/api/http';
import { ApiError, serverFetch } from '@/lib/api/server';
import { LOGIN_PATH } from '@/lib/routes';

type OrvalResponse = { status: number; data: unknown };
type Success<R extends OrvalResponse> = Extract<R, { status: 200 | 201 | 202 | 204 }>['data'];

/**
 * Oturumlu sunucu okuması (`serverFetch`: cookie iletilir, `no-store`; "use cache" yok, kişisel veri istekler arası
 * saklanmaz). `R` Orval'ın yanıt birliğidir (`getMeResponse` …), yol üretilen `get…Url()` yardımcısından. Oturum
 * geçersizse (401) giriş sayfasına yönlendirir; `missing` durumları (ör. 404) `null` döner, diğer hatalar sayfanın
 * hata sınırına (`(app)/error.tsx`) düşer.
 */
export async function fetchMine<R extends OrvalResponse>(path: string): Promise<Success<R>>;
export async function fetchMine<R extends OrvalResponse>(
  path: string,
  options: { missing: readonly number[] },
): Promise<Success<R> | null>;
export async function fetchMine<R extends OrvalResponse>(
  path: string,
  { missing = [] }: { missing?: readonly number[] } = {},
): Promise<Success<R> | null> {
  try {
    return okData(await serverFetch<R>(path)) as Success<R>;
  } catch (error) {
    if (error instanceof ApiError) {
      if (error.status === 401) redirect({ href: LOGIN_PATH, locale: await getLocale() });
      if (missing.includes(error.status)) return null;
    }
    throw error;
  }
}
