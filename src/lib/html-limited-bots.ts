import { HTML_LIMITED_BOT_UA_RE } from 'next/dist/shared/lib/router/utils/html-bots';

/**
 * Belge isteği işareti (WEB-185). cacheComponents'ta Next her sayfanın prerender kabuğunu gönderip HTTP durumunu
 * 200'e sabitler, sayfanın kalanını sonradan "resume" eder: `notFound()` yalnız noindex'li 404 içeriğine,
 * `permanentRedirect()` istemci yönlendirmesine döner (yumuşak 404). Bu uygulamada kabuk her rotada **boştur** (kök
 * layout `instant = false` + `connection()`; `prerender-manifest` `response: "empty"`), yani kullanıcıya hiçbir şey
 * kazandırmaz. Kabuğu atlamanın Next'teki tek yolu "HTML-limited bot" sayılmaktır (User-Agent ile; rota ya da başlık
 * ayarı yok). Proxy tarayıcının **belge** isteklerinin (RSC/prefetch değil) User-Agent'ına bu işareti ekler; sayfa
 * kabuksuz, yine akışlı çizilir ve ilk parçadan önce verilen karar gerçek durum kodu olur (404/308). İşaret Go'ya
 * iletilmez (`stripDocumentMark`, `lib/api/server.ts`).
 *
 * Bedel ve kural: belge isteğinde metadata "blocking" çözülür (gövde akmadan `<head>`'e yazılır). Bu yüzden
 * **`loading.tsx` altındaki sayfanın `generateMetadata`'sı Go'yu beklemesin** (çeviri/env/parametreyle yetinsin);
 * beklerse ilk yüklemede iskelet o okuma kadar gecikir. `src/architecture.test.ts` bunu denetler (bilinen istisna:
 * yasal metin sayfaları). Davranış Next'in iç değişkenine (`shouldForceDynamicPPRRender`, `app-page-runtime`) dayanır;
 * Next yükseltmesinde ilk `e2e/http-status.spec.ts` kırılır.
 */
export const DOCUMENT_RENDER_MARK = 'KoroDocumentRender';

/**
 * `next.config.ts` → `htmlLimitedBots` (WEB-003, WEB-185). "HTML-limited" sayılan istekler kabuğu atlayıp sayfayı
 * dinamik çizerek alır: gerçek 404/308 ve `<head>`'de metadata. Next'in varsayılan listesine (Bingbot, Yandex, sosyal
 * önizleyiciler…) Googlebot ve proxy'nin belge işareti eklenir; liste Next sürümüyle güncel kalsın diye varsayılan
 * buradan türetilir.
 */
export const htmlLimitedBots = new RegExp(
  `${HTML_LIMITED_BOT_UA_RE.source}|Googlebot|${DOCUMENT_RENDER_MARK}`,
  'i',
);

const MARK_SUFFIX = ` ${DOCUMENT_RENDER_MARK}`;

/**
 * Tarayıcının sayfa belgesi isteği mi: GET/HEAD ve Next istemcisinin gezinme/prefetch (RSC) isteği değil.
 *
 * RSC istekleri kesinlikle işaretlenmemeli. İşaretli prefetch'te Next hazır kabuk yerine sayfanın tamamını çizer;
 * istemci bu yanıtı dinamik parametreden bağımsız anahtarla önbelleğe alabilir ve aynı rotanın **başka** kaydını
 * gösterir (adres doğru, içerik yanlış). Ayrıca görünen her bağlantı Go'ya tam sayfa okuması yaptırır.
 *
 * `RSC` ve `Next-Router-*` başlıkları proxy'de **görünmez**: Next onları proxy'yi çağırmadan önce söker, sonra geri
 * ekler (`next/dist/server/web/adapter.js` `FLIGHT_HEADERS`). Bu yüzden proxy'ye ulaşan izlere bakılır: belge
 * gezinmesi `Accept: text/html` taşır; Next istemcisi `text/html` istemez, `Next-Url` ve (tarayıcı ekler)
 * `Sec-Fetch-Dest: empty` yollar. Bu izlerden hiçbiri yoksa (curl, izleme) belge sayılır.
 */
export function isDocumentRequest(method: string, headers: Pick<Headers, 'get' | 'has'>): boolean {
  const m = method.toUpperCase();
  if ((m !== 'GET' && m !== 'HEAD') || headers.has('rsc')) return false;
  if (headers.get('accept')?.includes('text/html')) return true;
  return !headers.has('next-url') && headers.get('sec-fetch-dest') !== 'empty';
}

/** Belge isteğinin User-Agent'ına işareti ekler (yerinde; zaten varsa dokunmaz). */
export function markDocumentRequest(headers: Headers): void {
  const ua = headers.get('user-agent') ?? '';
  if (ua.endsWith(MARK_SUFFIX) || ua === DOCUMENT_RENDER_MARK) return;
  headers.set('user-agent', ua ? `${ua}${MARK_SUFFIX}` : DOCUMENT_RENDER_MARK);
}

/** İşareti User-Agent'tan söker (Go'ya, denetim kaydına gerçek istemci değeri gitsin). */
export function stripDocumentMark(ua: string): string {
  if (ua === DOCUMENT_RENDER_MARK) return '';
  return ua.endsWith(MARK_SUFFIX) ? ua.slice(0, -MARK_SUFFIX.length) : ua;
}
