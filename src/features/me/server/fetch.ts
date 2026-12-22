import 'server-only';

import { getLocale } from 'next-intl/server';

import { loginOrSessionCheck } from '@/features/auth/server/session-check';
import { redirect } from '@/i18n/navigation';
import { etagOf } from '@/lib/api/etag';
import { isMfaRequired, okData } from '@/lib/api/http';
import { ApiError, serverFetch } from '@/lib/api/server';

export type OrvalResponse = { status: number; data: unknown; headers?: Headers };
export type Success<R extends OrvalResponse> = Extract<
  R,
  { status: 200 | 201 | 202 | 204 }
>['data'];

/**
 * Oturumlu sunucu okuması (`serverFetch`: cookie iletilir, `no-store`; "use cache" yok, kişisel veri istekler arası
 * saklanmaz). `R` Orval'ın yanıt birliğidir (`getMeResponse` …), yol üretilen `get…Url()` yardımcısından. Oturum
 * geçersizse (401) giriş sayfasına yönlendirir; çerez bu sırada yenilendiyse önce oturum denetlenir
 * (`loginOrSessionCheck`, WEB-208). `missing` (HTTP durumu ya da Go sorun kodu, ör. `404`,
 * `'students.verification_required'`) `null` döner, diğer hatalar sayfanın hata sınırına (`(app)/error.tsx`) düşer.
 * Kod, durumdan daha dar seçimdir: "öğrenci doğrulaması yok" 403'ü başka bir 403'le karışmaz (WEB-004).
 *
 * `search`: kişisel ölçütlü listelerin okuması `POST …/search` gövdesiyledir (BE-128, WEB-020): ölçütler, `limit` ve
 * imleç istek dizgisine (erişim loglarına) girmez. Okumadır: yine `no-store`, `Idempotency-Key` yok (Go'da isteğe
 * bağlı ve etkisiz), koşul kapısından muaf.
 *
 * `surfaceMfa`: `missing` 403'ü kapsasa da `authz.mfa_required` fırlar (WEB-207). Erişim var, yalnız iki adımlı
 * doğrulama eksik: bölüm sessizce kaybolmaz, sayfa kapısı (`guardPage`) kurulum ya da kod adımını gösterir.
 */
type Missing = readonly (number | string)[];
type ReadOptions = { search?: object; surfaceMfa?: boolean };

function searchInit(search: object): RequestInit {
  return {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(search),
  };
}

async function readMine<R extends OrvalResponse>(
  path: string,
  missing: Missing,
  { search, surfaceMfa }: ReadOptions,
): Promise<R | null> {
  try {
    const response =
      search === undefined
        ? await serverFetch<R>(path)
        : await serverFetch<R>(path, searchInit(search));
    okData(response);
    return response;
  } catch (error) {
    if (error instanceof ApiError) {
      if (error.status === 401) {
        redirect({ href: await loginOrSessionCheck(), locale: await getLocale() });
      }
      if (surfaceMfa && isMfaRequired(error)) throw error;
      if (missing.includes(error.status) || (error.code && missing.includes(error.code))) {
        return null;
      }
    }
    throw error;
  }
}

export async function fetchMine<R extends OrvalResponse>(
  path: string,
  options?: ReadOptions,
): Promise<Success<R>>;
export async function fetchMine<R extends OrvalResponse>(
  path: string,
  options: ReadOptions & { missing: Missing },
): Promise<Success<R> | null>;
export async function fetchMine<R extends OrvalResponse>(
  path: string,
  { missing = [], ...options }: ReadOptions & { missing?: Missing } = {},
): Promise<Success<R> | null> {
  const response = await readMine<R>(path, missing, options);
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
  const response = await readMine<R>(path, missing, {});
  if (!response) return null;
  return { data: okData(response) as Success<R>, etag: etagOf(response) };
}
