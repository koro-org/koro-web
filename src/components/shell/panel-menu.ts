import { hostCookie, readSiteCookie, siteCookieLines } from '@/lib/site-cookie';

/**
 * Yan menünün daralma tercihi (07 §3.3: "ikonlara daralır, durum çerezde"). Oturum ya da kişisel veri değil, yalnız
 * görünüm tercihi: `koro_panel_menu=dar`, bir yıl, `SameSite=Lax`; HTTPS'te `__Host-` önekli ve `Secure`
 * (`lib/site-cookie.ts`, WEB-223). Çerezi tarayıcı yazar (`panel-collapse.ts`); sunucu yalnız bu adı okur (`panel-menu-server.ts`), menü ilk boyamada doğru genişlikte gelir (WEB-214).
 */
export const PANEL_MENU_COOKIE = hostCookie('koro_panel_menu');
const NARROW = 'dar';
const ONE_YEAR = 60 * 60 * 24 * 365;

/** Çerez başlığından (`a=1; koro_panel_menu=dar`) tercih; yoksa ya da tanınmıyorsa geniş (saf). */
export function parsePanelMenuCookie(cookieHeader: string | null | undefined): boolean {
  const isNarrow = (value: string): value is typeof NARROW => value === NARROW;
  return readSiteCookie(cookieHeader, PANEL_MENU_COOKIE, isNarrow) !== undefined;
}

/** Tarayıcı çerezine yazılacak satırlar. Geniş menü çerezi siler. */
export function panelMenuCookies(collapsed: boolean, secure: boolean): string[] {
  return siteCookieLines(PANEL_MENU_COOKIE, collapsed ? NARROW : undefined, {
    secure,
    maxAge: ONE_YEAR,
  });
}
