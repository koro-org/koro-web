import { UNSUBSCRIBE_PATH } from '../../lib/routes';

/**
 * Ticari e-postanın tek tık abonelikten çıkma bağlantısı (WEB-037; Go BE-062, Q-34: taban web'i gösterir).
 *
 * Go her alıcıya `<CONSENT_UNSUBSCRIBE_BASE_URL>/<belirteç>` üretir (taban `https://<site>/abonelikten-cik`) ve aynı
 * adresi iki yere koyar:
 * - e-posta altbilgisi (insan, GET) → `[locale]/(email)/abonelikten-cik/[token]` sayfası: amaç + düğme;
 * - `List-Unsubscribe` + `List-Unsubscribe-Post: List-Unsubscribe=One-Click` (posta sağlayıcısı, RFC 8058 POST) →
 *   App Router'da aynı segmentte `page.tsx` ile `route.ts` olamadığı için proxy aynı yoldaki POST'u
 *   `ONE_CLICK_HANDLER_PATH` route handler'ına iç yeniden yazımla verir; handler Go'nun `confirmUnsubscribe`'ına iletir.
 *
 * Belirteç kimlik kanıtıdır (Go HMAC'i: kullanıcı kimliği + amaç + süre) ve yolda durur. Bu yüzden yanıtlar
 * önbelleğe girmez, dizine alınmaz, `Referer` taşımaz (`UNSUBSCRIBE_RESPONSE_HEADERS`; sayfada ayrıca
 * `<meta name="referrer">`), Next'in geliştirme istek logu bu yolları yazmaz (`UNSUBSCRIBE_LOG_IGNORE`) ve web kodu
 * belirteci hiçbir yere loglamaz.
 */

/**
 * RFC 8058 POST'unun iç hedefi. `/api/*` altında: Traefik public `/api/*`'ı Go'ya gönderdiği için dışarıdan doğrudan
 * ulaşılmaz (`/api/revalidate` ile aynı), tek giriş proxy'nin `/abonelikten-cik/<belirteç>` POST yeniden yazımıdır.
 */
export const ONE_CLICK_HANDLER_PATH = '/api/one-click-unsubscribe';

/**
 * Belirtecin biçimi: Go'nun ürettiği base64url (dolgusuz), en çok 200 karakter (Go `MaxUnsubscribeToken`; sözleşmede
 * yalnız açıklamada). Biçim dışı değer Go'ya gitmez: Orval'ın yol yardımcıları değeri kodlamaz, `/`, `..`, `%` ile
 * yol enjeksiyonu böyle kapanır. Geçerliliğe (imza, süre) yalnız Go karar verir.
 */
const TOKEN = /^[A-Za-z0-9_-]{1,200}$/;

export function isUnsubscribeToken(value: string): boolean {
  return TOKEN.test(value);
}

/** Dil öneksiz `/abonelikten-cik/<tek parça>` (Go dil öneki koymaz). */
const ONE_CLICK_SOURCE = new RegExp(`^${UNSUBSCRIBE_PATH}/([^/]+)$`);

/**
 * Proxy için: RFC 8058 POST'u mu? Öyleyse iç hedef yol (`/api/one-click-unsubscribe/<parça>`), değilse `undefined`.
 * Yalnız `POST` ve yalnız Go'nun ürettiği biçim (dil öneki yok, tek parça); GET/HEAD sayfaya gider. Parça olduğu gibi
 * (yüzde kodlu) taşınır; biçimini handler denetler (`isUnsubscribeToken`) ve her bozuk bağlantıya aynı yanıtı verir.
 */
export function oneClickRewritePath(method: string, pathname: string): string | undefined {
  if (method.toUpperCase() !== 'POST') return undefined;
  const segment = ONE_CLICK_SOURCE.exec(pathname)?.[1];
  return segment ? `${ONE_CLICK_HANDLER_PATH}/${segment}` : undefined;
}

/** Abonelikten çıkma sayfasının ve tek tık yanıtının başlıkları (belirteç yolda). */
export const UNSUBSCRIBE_RESPONSE_HEADERS = {
  'Cache-Control': 'no-store',
  'Referrer-Policy': 'no-referrer',
  'X-Robots-Tag': 'noindex, nofollow',
} as const;

const HEADER_LIST = Object.entries(UNSUBSCRIBE_RESPONSE_HEADERS).map(([key, value]) => ({
  key,
  value,
}));

/**
 * next.config `headers()` kuralları: genel güvenlik başlıklarından sonra gelir, aynı anahtarı (Referrer-Policy) ezer
 * (Next: aynı yola uyan son kural geçerli). Sayfa yolu isteğe bağlı dil önekiyle (`/en/abonelikten-cik/…`); kurallar
 * proxy yeniden yazımından sonraki yola da uygulandığı için iç hedef ayrıca (yoksa genel kural handler'ın
 * `Referrer-Policy`'sini ezer).
 */
export const UNSUBSCRIBE_HEADER_RULES = [
  { source: `/:locale?${UNSUBSCRIBE_PATH}/:token`, headers: HEADER_LIST },
  { source: `${ONE_CLICK_HANDLER_PATH}/:token`, headers: HEADER_LIST },
];

/**
 * Next'in istek logunda (yalnız `next dev` yazar; üretim sunucusu istek logu tutmaz) belirteç taşıyan yollar:
 * sayfa, tek tık iç hedefi ve tarayıcı düğmesinin Go ucu (`/api/v1/unsubscribe-links/<belirteç>`, yerelde Next ters
 * vekiller).
 */
export const UNSUBSCRIBE_LOG_IGNORE: RegExp[] = [
  new RegExp(`${UNSUBSCRIBE_PATH}/`),
  new RegExp(`${ONE_CLICK_HANDLER_PATH}/`),
  /\/api\/v1\/unsubscribe-links\//,
];
