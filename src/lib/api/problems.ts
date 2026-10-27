import { problemCodes } from './generated/problem-codes';
import { ApiError } from './http';

/**
 * Hata → kullanıcıya gösterilecek çeviri anahtarı (backend `problems.json` kataloğundan).
 * Sıra: okura özgü metin (`audience` verildiyse `<okur ad alanı>.<code>`, ör. `buyerErrors.catalog.payee_not_active`)
 * → `errors.<code>` (ör. `errors.events.capacity_full`) → durum koduna göre platform kodu (`errors.not_found` …) →
 * `errors.generic`. Ağ hatası `errors.network`. Bilinmeyen (katalogda olmayan) kod hiçbir zaman anahtar olarak kullanılmaz.
 */
const BY_STATUS: Record<number, string> = {
  400: 'bad_request',
  401: 'unauthenticated',
  403: 'forbidden',
  404: 'not_found',
  405: 'method_not_allowed',
  406: 'not_acceptable',
  408: 'request_timeout',
  409: 'conflict',
  410: 'gone',
  412: 'precondition_failed',
  413: 'payload_too_large',
  415: 'unsupported_media_type',
  422: 'validation_failed',
  428: 'precondition_required',
  429: 'rate_limited',
  500: 'internal_error',
  503: 'unavailable',
};

export type HasKey = (key: string) => boolean;

/**
 * Hatayı okuyan taraf (WEB-026). `errors.<code>` metinleri satıcı/yönetici dilindedir; aynı kod alıcı yüzeyinde
 * (şirket paneli: sepet, teklif, sipariş) başka söylenmeliyse metni bu okurun ad alanında durur. Okura özgü metni
 * olmayan kod `errors.<code>`'a düşer. Okur React ağacında `ProblemAudienceProvider` ile verilir.
 */
export type ProblemAudience = 'buyer';

export const AUDIENCE_NAMESPACES: Readonly<Record<ProblemAudience, string>> = {
  buyer: 'buyerErrors',
};

export function problemMessageKey(
  error: unknown,
  has: HasKey,
  audience?: ProblemAudience,
): string {
  if (!(error instanceof ApiError)) {
    return error instanceof TypeError ? 'errors.network' : 'errors.generic';
  }
  const code = error.code;
  if (code && problemCodes.has(code)) {
    const forAudience = audience && `${AUDIENCE_NAMESPACES[audience]}.${code}`;
    if (forAudience && has(forAudience)) return forAudience;
    if (has(`errors.${code}`)) return `errors.${code}`;
  }
  const byStatus = BY_STATUS[error.status];
  if (byStatus && has(`errors.${byStatus}`)) return `errors.${byStatus}`;
  return 'errors.generic';
}
