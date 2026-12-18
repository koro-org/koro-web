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
export type ProblemAudience = 'buyer' | 'reader' | 'party';

/**
 * `reader` (WEB-035): gönderi/kuruluş okurunun güvenlik eylemleri (gizle, şikâyet et). Go görünmeyen hedefi var
 * olmayanla aynı 404'le söyler; okura "içerik artık görüntülenemiyor" denir.
 * `party` (WEB-135): para kararları ve para belgeleri (finans yönetimi, teklif onayı, ticaret politikası, dekont, fatura
 * PDF'i, iade kanıtı). Düğmeyi görebilen kişinin düz 403'ü, kaydın tarafı olan kuruluşa üyeliğindendir (BE-229, BE-254,
 * BE-256): "başka bir yönetici yapmalı" denir.
 */
export const AUDIENCE_NAMESPACES: Readonly<Record<ProblemAudience, string>> = {
  buyer: 'buyerErrors',
  reader: 'readerErrors',
  party: 'partyErrors',
};

/**
 * Katalogdaki bir kodun çeviri anahtarı (okura özgü metin → `errors.<code>`); kod katalogda yoksa ya da metni yoksa
 * undefined. Problemin kodu (`problemMessageKey`) ve alan girdisinin kendi kodu (`errors[i].code`, BE-140;
 * `problemOutcome`) aynı kuralla çevrilir.
 */
export function codeMessageKey(
  code: string | undefined,
  has: HasKey,
  audience?: ProblemAudience,
): string | undefined {
  if (!code || !problemCodes.has(code)) return undefined;
  const forAudience = audience && `${AUDIENCE_NAMESPACES[audience]}.${code}`;
  if (forAudience && has(forAudience)) return forAudience;
  return has(`errors.${code}`) ? `errors.${code}` : undefined;
}

export function problemMessageKey(
  error: unknown,
  has: HasKey,
  audience?: ProblemAudience,
): string {
  if (!(error instanceof ApiError)) {
    return error instanceof TypeError ? 'errors.network' : 'errors.generic';
  }
  const byCode = codeMessageKey(error.code, has, audience);
  if (byCode) return byCode;
  const byStatus = BY_STATUS[error.status];
  if (byStatus && has(`errors.${byStatus}`)) return `errors.${byStatus}`;
  return 'errors.generic';
}
