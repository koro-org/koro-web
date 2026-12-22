import createIntlMiddleware from 'next-intl/middleware';
import { type NextRequest, NextResponse } from 'next/server';

import { INSTAGRAM_PAGE_HEADERS, instagramQueryHash } from './features/instagram/proxy-rules';
import { oneClickRewritePath } from './features/unsubscribe/link';
import { localeCookie, localePrefix, OLD_LOCALE_COOKIE, routing } from './i18n/routing';
import { isProtectedPath, LOGIN_PATH, PAGE_PATH_HEADER } from './lib/routes';
import { appLinkRedirect } from './lib/app-links';
import { isDocumentRequest, markDocumentRequest } from './lib/html-limited-bots';
import {
  buildCsp,
  createNonce,
  parsePublicMediaOrigin,
  parseStorageOrigin,
} from './lib/security/csp';
import { hasSensitiveQuery } from './lib/security/sensitive-query';
import { readSessionCookie } from './lib/session';

/**
 * Next 16 proxy (eski middleware). Yalnızca:
 * 1. dil (next-intl: öneksiz tr, `/en/...`),
 * 2. **iyimser** oturum yönlendirmesi: korumalı gruplarda oturum cookie'si yoksa `/giris?next=…`
 *    (cookie'nin geçerliliğini ve yetkiyi Go denetler; burada iş kuralı/yetki yok),
 * 3. istek başına CSP nonce'u,
 * 4. Go'nun e-postaya koyduğu uygulama yolları (`/me/registrations/<id>` …; T-377) → Türkçe sayfalara 307
 *    (`appLinkRedirect`, bildirim kataloğundan; bilinmeyen yol olduğu gibi geçer → 404). Rol bilinmez: `/admin/…`
 *    yolları yönetim ekranına gider, yetkiyi Go denetler (WEB-032). Org türü bilinmez: `/orgs/{org_id}/…` yolları
 *    oturumlu çözücüye (`/bildirim-ac/<yol>`, WEB-061) gider; oturum yoksa 2. adım onu girişe gönderir,
 * 5. RFC 8058 tek tık abonelikten çıkma: posta sağlayıcısının `POST /abonelikten-cik/<belirteç>` isteği aynı yoldaki
 *    sayfaya değil route handler'a iç yeniden yazımla gider (`oneClickRewritePath`; WEB-037). Yalnız POST, yalnız dil
 *    öneksiz tek parça; GET sayfadır. Dil, oturum, CSP adımları bu isteğe uygulanmaz; yol (belirteç) loglanmaz.
 * 6. Form güvenliği (WEB-051; `components/forms/client-form.tsx`): sayfaya gelen her POST (hidrasyondan önce
 *    tarayıcının kendi form gönderimi; Server Action yok) gövdesi okunmadan aynı adrese 303 ile GET'e döner; hassas
 *    adlı sorgu parametresi (`password`, `token`, `email` …; `lib/security/sensitive-query.ts`) taşıyan istek
 *    sorgusuz adrese 303 ile yönlenir. İkisi de diğer adımlardan önce: korumalı sayfa yönlendirmesi sorguyu `next`'e
 *    taşımasın.
 * 7. Instagram onayından dönüş ve veri silme açıklaması (WEB-152): `?code=…` aynı adresin parçasına taşınır (303).
 *    6. adımdan önce: `code` hassas addır, orada atılırdı.
 * 8. Belge isteği işareti (WEB-185; `lib/html-limited-bots.ts`): GET/HEAD belge isteğinin (istemci gezinmesi ya da
 *    prefetch değil) User-Agent'ına `KoroDocumentRender` eklenir; Next boş prerender kabuğunu atlar, `notFound()`
 *    gerçek 404 döner.
 * 9. Sayfanın dil öneksiz adresi istek başlığında (`PAGE_PATH_HEADER`, WEB-208): Go 401 verirse sunucu okuması oturum
 *    denetiminden sonra dönülecek yeri bilir. İstemcinin gönderdiği değerin üstüne yazılır.
 * 10. Dil çerezinin eski adı (WEB-223): değeri bu istekte de geçerlidir, yanıtta yeni ada taşınır (`withLocaleCookie`).
 * Giriş sayfasından "cookie var → panele" yönlendirmesi bilerek yok: süresi dolmuş cookie döngü yaratır.
 */
const intl = createIntlMiddleware(routing);

const dev = process.env.NODE_ENV === 'development';
/** Nesne depolama origin'i (CSP connect-src; imzalı adrese dosya yükleme). Geçersizse açılışta hata. */
const storageOrigin = parseStorageOrigin(process.env.KORO_STORAGE_ORIGIN, { dev });
/** Public medya origin'i (CSP img-src; kalıcı logo/kapak adresleri, BE-120). */
const publicMediaOrigin = parsePublicMediaOrigin(process.env.KORO_PUBLIC_MEDIA_ORIGIN, { dev });

/** `/en/panel` → { prefix: '/en', path: '/panel' }; `/panel` → { prefix: '', path: '/panel' }. */
export function splitLocale(pathname: string): { prefix: string; path: string } {
  for (const locale of routing.locales) {
    if (pathname === `/${locale}` || pathname.startsWith(`/${locale}/`)) {
      const rest = pathname.slice(locale.length + 1) || '/';
      return { prefix: localePrefix(locale), path: rest };
    }
  }
  return { prefix: '', path: pathname };
}

/**
 * Formun adrese ya da sayfaya düşen gönderimi (WEB-051). POST: tarayıcının kendi form gönderimi (`ClientForm`
 * `method="post"`, `action` yok → o anki sayfa); Next sayfayı yine çizerdi, 303 ile yenilemede yeniden gönderim
 * sorusu ve geçmişte POST kaydı kalmaz. `Next-Action` başlıklı istek Next'e bırakılır (Server Action yok; olursa
 * Next kendisi denetler). Hassas sorgu: parametrelerin tamamı atılır (hepsi aynı formun alanlarıdır).
 */
function formSafetyRedirect(request: NextRequest): NextResponse | undefined {
  const sensitive = hasSensitiveQuery(request.nextUrl.searchParams);
  const formPost = request.method.toUpperCase() === 'POST' && !request.headers.has('next-action');
  if (!formPost && !sensitive) return undefined;
  const url = request.nextUrl.clone();
  if (sensitive) url.search = '';
  return NextResponse.redirect(url, 303);
}

/** Instagram'ın `?code=…` ile açtığı sayfanın sorgusu → adres parçası (`instagram/proxy-rules.ts`). Değer loglanmaz. */
function instagramRedirect(request: NextRequest): NextResponse | undefined {
  if (request.method.toUpperCase() !== 'GET') return undefined;
  const { path } = splitLocale(request.nextUrl.pathname);
  const hash = instagramQueryHash(path, request.nextUrl.searchParams);
  if (!hash) return undefined;
  const url = request.nextUrl.clone();
  url.search = '';
  url.hash = hash;
  return NextResponse.redirect(url, { status: 303, headers: INSTAGRAM_PAGE_HEADERS });
}

/**
 * next-intl'i çalıştırır; eski adlı dil çerezi varsa değerini yeni ada taşır, eskisini siler (WEB-223). next-intl değeri
 * `request.cookies`'ten okur. `cookies.set` istek başlığını da baştan yazar (değerleri kodlayarak): Next'e giden başlık,
 * oturum çerezi değişmesin diye gelen hâline döndürülür.
 */
function withLocaleCookie(request: NextRequest): NextResponse {
  const { name, ...attributes } = localeCookie;
  const old =
    name === OLD_LOCALE_COOKIE ? undefined : request.cookies.get(OLD_LOCALE_COOKIE)?.value;
  if (old === undefined) return intl(request);

  const move = !request.cookies.has(name) && routing.locales.some((locale) => locale === old);
  if (move) {
    const header = request.headers.get('cookie')!;
    request.cookies.set(name, old);
    request.headers.set('cookie', header);
  }
  const response = intl(request);
  // next-intl bu istekte başka bir dil yazdıysa (adres `/en/…`) o geçerlidir.
  if (move && !response.cookies.has(name)) response.cookies.set(name, old, attributes);
  // `maxAge: 0` değil: Next ara katmanın çerezini yeniden yazarken sıfırı düşürür, eski ad boş değerle kalırdı.
  response.cookies.set(OLD_LOCALE_COOKIE, '', { ...attributes, expires: new Date(0) });
  return response;
}

export function proxy(request: NextRequest): NextResponse {
  const oneClick = oneClickRewritePath(request.method, request.nextUrl.pathname);
  if (oneClick) {
    const url = request.nextUrl.clone();
    url.pathname = oneClick;
    url.search = '';
    return NextResponse.rewrite(url);
  }

  const instagram = instagramRedirect(request);
  if (instagram) return instagram;

  const formRedirect = formSafetyRedirect(request);
  if (formRedirect) return formRedirect;

  const { prefix, path } = splitLocale(request.nextUrl.pathname);

  // Go dil öneki koymaz: yalnız öneksiz yol. Tarayıcı `#…` parçasını yönlendirmede korur.
  const appLink =
    path === request.nextUrl.pathname ? appLinkRedirect(path, request.nextUrl.search) : undefined;
  if (appLink) {
    const url = request.nextUrl.clone();
    const [pathname, search] = appLink.split('?');
    url.pathname = pathname!;
    url.search = search ? `?${search}` : '';
    return NextResponse.redirect(url, 307);
  }

  if (isProtectedPath(path) && !readSessionCookie(request.headers.get('cookie'))) {
    const url = request.nextUrl.clone();
    url.pathname = `${prefix}${LOGIN_PATH}`;
    url.search = '';
    url.searchParams.set('next', `${path}${request.nextUrl.search}`);
    return NextResponse.redirect(url);
  }

  const nonce = createNonce();
  const csp = buildCsp(nonce, { dev, storageOrigin, publicMediaOrigin });
  // next-intl, gelen istek başlıklarını kopyalayıp Next'e iletir; nonce render'a böyle ulaşır.
  request.headers.set('x-nonce', nonce);
  request.headers.set('content-security-policy', csp);
  request.headers.set(PAGE_PATH_HEADER, `${path}${request.nextUrl.search}`);
  // Belge isteği boş prerender kabuğunu atlar: `notFound()`/`permanentRedirect()` gerçek 404/308 olur (WEB-185).
  if (isDocumentRequest(request.method, request.headers)) markDocumentRequest(request.headers);

  const response = withLocaleCookie(request);
  response.headers.set('Content-Security-Policy', csp);
  return response;
}

export const config = {
  // API (Go'ya Traefik yönlendirir; yerelde rewrite), sağlık ucu (`/healthz`, dil öneki almaz), Next iç
  // dosyaları, metadata ve uzantılı statik dosyalar hariç her yol. Prefetch istekleri de geçer: next-intl'in dil
  // yeniden yazması onlara da gerekir.
  matcher: ['/((?!api|healthz|_next|_vercel|favicon.ico|robots.txt|sitemap.xml|.*\\..*).*)'],
};
