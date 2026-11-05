import 'server-only';

import {
  type confirmUnsubscribeResponse,
  getConfirmUnsubscribeUrl,
} from '@/lib/api/generated/endpoints/consent/consent';
import { type ProblemCode, problemCodes } from '@/lib/api/generated/problem-codes';
import { problemResponse } from '@/lib/api/problem-response';
import { retryAfterSeconds } from '@/lib/api/http';
import { anonymousFetch, ApiError } from '@/lib/api/server';

import { UNSUBSCRIBE_RESPONSE_HEADERS } from '../link';
import { isUnsubscribeToken } from '../token';

/**
 * RFC 8058 tek tık abonelikten çıkma (WEB-037): posta sağlayıcısının `POST /abonelikten-cik/<belirteç>` isteği (proxy
 * `/api/one-click-unsubscribe/<belirteç>`'e yeniden yazar) → Go `confirmUnsubscribe`.
 *
 * **CSRF ve kaynak denetimi.** Sağlayıcı isteği cookie'siz (RFC 8058: cookie, yetkilendirme ya da başka bağlam
 * taşımaz), JS'siz ve önceden alınmış bir CSRF belirteci olmadan atar; bu uçta CSRF belirteci istenemez. Gerekmez de:
 * - Eylemin tek yetkisi yoldaki imzalı belirteçtir (Go HMAC'i; kullanıcı + amaç + süre). Tarayıcının kendiliğinden
 *   eklediği hiçbir kimlik kullanılmaz: gelen cookie Go'ya iletilmez (`anonymousFetch`), Go da bu uçta cookie'yi yok
 *   sayar. Klasik CSRF'in sömürdüğü "kurbanın oturumuyla istek" burada yok; belirteci bilen zaten doğrudan POST atabilir.
 * - Yine de bu yol Go'nun API'sinden geniş tutulmaz: Go bütün yazmalara `http.CrossOriginProtection` uygular (05 §10.7),
 *   biz Go'ya sunucudan, `Sec-Fetch-Site`/`Origin`'siz gittiğimiz için onun denetimi burada aynı kuralla yapılır
 *   (`isCrossOriginRequest`): tarayıcının başka siteden attığı istek 403 `csrf_rejected`; başlıksız istek (sunucu,
 *   posta sağlayıcısı) geçer. Taban Go'nun ucunu gösterseydi davranış aynı olurdu; Go'nun ek güvenilen origin'leri
 *   (`TrustedOrigins`) burada yok, yani bu yol Go'dan dar.
 * - Muafiyet dar: yalnız `POST`, yalnız dil öneksiz `/abonelikten-cik/<tek parça>` (`oneClickRewritePath`), yalnız
 *   RFC 8058 gövdesi `List-Unsubscribe=One-Click` (`application/x-www-form-urlencoded` ya da `multipart/form-data`,
 *   en çok `MAX_ONE_CLICK_BODY_BYTES`), yalnız biçimi doğru belirteç. İç hedef (`/api/…`) dışarıdan doğrudan erişilmez.
 *
 * **Yanıt.** 204 (Go'nun cevabı; abonelik var ya da yok aynı, rıza durumu sızmaz), yönlendirme asla (RFC 8058).
 * Hata: Go'nun 4xx kodu durumuyla (422 `consent.invalid_unsubscribe_link`: her bozuk/süresi dolmuş bağlantıya aynı),
 * Go'ya ulaşılamaz ya da 5xx → 503 `unavailable` (sağlayıcı yeniden deneyebilir). `detail` ve Go'nun gövdesi geçmez.
 * Hiçbir yol loglanmaz; yanıt önbelleğe girmez, `Referer` ve dizin başlıkları kapalı.
 */

/** RFC 8058 gövdesi `List-Unsubscribe=One-Click`; çok parçalı biçimin sınırlarına yetecek kadar pay. */
export const MAX_ONE_CLICK_BODY_BYTES = 2048;

const FORM_MEDIA_TYPES = ['application/x-www-form-urlencoded', 'multipart/form-data'];

type HeaderSource = Pick<Headers, 'get'>;

/**
 * Go `net/http.CrossOriginProtection.Check`'in POST için aynısı: `Sec-Fetch-Site` varsa yalnız `same-origin`/`none`;
 * yoksa `Origin` varsa ana makinesi `Host`'a eşit olmalı; ikisi de yoksa (tarayıcı dışı istemci) geçer. Go'nun
 * `AddTrustedOrigin` istisnası yok.
 */
export function isCrossOriginRequest(headers: HeaderSource): boolean {
  const site = headers.get('sec-fetch-site');
  if (site) return site !== 'same-origin' && site !== 'none';
  const origin = headers.get('origin');
  if (!origin) return false;
  try {
    return new URL(origin).host !== headers.get('host');
  } catch {
    return true;
  }
}

type BodyVerdict =
  'ok' | Extract<ProblemCode, 'unsupported_media_type' | 'payload_too_large' | 'bad_request'>;

/** Gövdeyi en çok `max` bayt okur; aşarsa okumayı keser ve `null` döner. */
async function readBounded(
  body: ReadableStream<Uint8Array> | null,
  max: number,
): Promise<Uint8Array<ArrayBuffer> | null> {
  const chunks: Uint8Array[] = [];
  let size = 0;
  if (body) {
    const reader = body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > max) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  }
  const out = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

/** RFC 8058 gövdesi mi: form kodlamalı `List-Unsubscribe=One-Click` (başka alan yok sayılır). */
export async function readOneClickBody(request: Request): Promise<BodyVerdict> {
  const contentType = request.headers.get('content-type') ?? '';
  const media = contentType.split(';')[0]!.trim().toLowerCase();
  if (!FORM_MEDIA_TYPES.includes(media)) return 'unsupported_media_type';
  if (Number(request.headers.get('content-length')) > MAX_ONE_CLICK_BODY_BYTES) {
    return 'payload_too_large';
  }
  // Okuma (istemci gövdeyi yarıda keserse) ve ayrıştırma hatası fırlamaz: handler her durumda problem+json döner,
  // Next'in 500'ü ve hata logu oluşmaz.
  try {
    const bytes = await readBounded(request.body, MAX_ONE_CLICK_BODY_BYTES);
    if (!bytes) return 'payload_too_large';
    const form =
      media === 'multipart/form-data'
        ? await new Response(bytes, { headers: { 'Content-Type': contentType } }).formData()
        : new URLSearchParams(new TextDecoder().decode(bytes));
    return form.get('List-Unsubscribe') === 'One-Click' ? 'ok' : 'bad_request';
  } catch {
    return 'bad_request';
  }
}

function refuse(code: ProblemCode, status?: number, retryAfter?: number): Response {
  const headers = new Headers(UNSUBSCRIBE_RESPONSE_HEADERS);
  if (retryAfter) headers.set('Retry-After', String(retryAfter));
  return problemResponse(code, { status, headers });
}

/**
 * Go'nun hatası → sağlayıcıya yanıt: katalogdaki 4xx kodu durumuyla, gerisi 503. 429'un `Retry-After`'ı (BE-178)
 * aynen iletilir (WEB-067): posta sağlayıcısı yeniden denemesini ona göre zamanlar.
 */
function refuseFromGo(error: unknown): Response {
  if (
    error instanceof ApiError &&
    error.status < 500 &&
    error.code &&
    problemCodes.has(error.code)
  ) {
    return refuse(error.code as ProblemCode, error.status, retryAfterSeconds(error));
  }
  return refuse('unavailable');
}

export async function confirmOneClick(request: Request, token: string): Promise<Response> {
  if (isCrossOriginRequest(request.headers)) return refuse('csrf_rejected');
  const body = await readOneClickBody(request);
  if (body !== 'ok') return refuse(body);
  if (!isUnsubscribeToken(token)) return refuse('consent.invalid_unsubscribe_link');
  try {
    await anonymousFetch<confirmUnsubscribeResponse>(getConfirmUnsubscribeUrl(token), {
      method: 'POST',
    });
  } catch (error) {
    return refuseFromGo(error);
  }
  return new Response(null, { status: 204, headers: UNSUBSCRIBE_RESPONSE_HEADERS });
}
