/**
 * Adrese (sorgu dizesine) hiç girmemesi gereken alanlar (WEB-051; AGENTS "kişisel veri URL'ye konmaz").
 *
 * Formlar Go'ya tarayıcıdan JSON gövdeyle gider (`ClientForm`: `method="post"`, gönder düğmesi hidrasyona kadar
 * kapalı). Yine de eski bir sayfa kopyası (dağıtım öncesi açık kalmış sekme, geri/ileri önbelleği) ya da elle
 * yazılmış bir bağlantı alanları adrese koyabilir: `/giris?email=…&password=…`. Savunma derinliği:
 * - proxy böyle bir sayfa isteğini sorgusuz adrese 303 ile yönlendirir (`hasSensitiveQuery`; parola yanıtın
 *   işlendiği sayfaya, oradan geçmişe ve tarayıcının adres çubuğuna kalmaz),
 * - `next dev`'in istek logu bu adresleri yazmaz (`SENSITIVE_QUERY_LOG_IGNORE`; üretim sunucusu istek logu tutmaz,
 *   hata takibi sorgu dizesini hiç almaz: `lib/error-tracking/scrub.ts`).
 *
 * Ad kalıbı form alanlarının adlarıdır (Go gövde alanları): kimlik bilgisi ve belirteç (`password`,
 * `current_password`, `reauth.password`, `totp_code`, `recovery_code`, `token`, `secret`) ve iletişim/ödeme kimliği
 * (`email`, `new_email`, `phone`, `iban`, `target_iban`, `tckn`). Sayfaların kendi sorgu parametreleri Türkçedir
 * (`ara`, `durum`, `sonraki`) ya da `next`; hiçbiri kalıba uymaz (proxy testi).
 * Bu modül bağımlılıksızdır: proxy ve `lib/request-log.ts` (next.config) içe aktarır.
 */
const SENSITIVE_NAME = '(?:password|passwd|secret|token|otp|code|iban|email|phone|tckn)';

/** Parametre adının kendisi ya da son kesimi hassas mı (`password`, `new_password`, `reauth.password`, `a[iban]`). */
const SENSITIVE_KEY = new RegExp(`(?:^|[._\\[-])${SENSITIVE_NAME}\\]?$`, 'i');

export function isSensitiveQueryKey(key: string): boolean {
  return SENSITIVE_KEY.test(key);
}

export function hasSensitiveQuery(params: URLSearchParams): boolean {
  for (const key of params.keys()) {
    if (isSensitiveQueryKey(key)) return true;
  }
  return false;
}

/**
 * next.config `logging.incomingRequests.ignore`: Next ham istek adresini (`/giris?email=…&password=…`) dener.
 * `g` bayrağı yok (`test` durumsuz kalmalı).
 */
export const SENSITIVE_QUERY_LOG_IGNORE: RegExp[] = [
  new RegExp(`[?&](?:[^=&#]*(?:[._-]|%5B))?${SENSITIVE_NAME}(?:%5D)?(?:[=&#]|$)`, 'i'),
];
