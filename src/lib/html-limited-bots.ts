import { HTML_LIMITED_BOT_UA_RE } from 'next/dist/shared/lib/router/utils/html-bots';

/**
 * `next.config.ts` → `htmlLimitedBots` (WEB-003). cacheComponents'ta tarayıcıya ve "DOM yetenekli" botlara önce
 * prerender kabuğu gider ve HTTP durumu 200'e sabitlenir: sonradan gelen `notFound()` yalnız noindex'li 404
 * içeriği, `permanentRedirect()` istemci yönlendirmesi olur. "HTML-limited" botlar kabuğu atlayıp sayfayı
 * bekleyerek alır: gerçek 404/308 ve `<head>`'de metadata. Next'in varsayılan listesine (Bingbot, Yandex, sosyal
 * önizleyiciler…) Googlebot eklenir; liste Next sürümüyle güncel kalsın diye varsayılan buradan türetilir.
 */
export const htmlLimitedBots = new RegExp(`${HTML_LIMITED_BOT_UA_RE.source}|Googlebot`, 'i');
