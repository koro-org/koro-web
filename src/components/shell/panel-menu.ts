/**
 * Yan menünün daralma tercihi (07 §3.3: "ikonlara daralır, durum çerezde"). Oturum ya da kişisel veri değil, yalnız
 * görünüm tercihi: `koro_panel_menu=dar`, bir yıl, `SameSite=Lax`. Çerezi tarayıcı yazar (`panel-collapse.ts`);
 * sunucu yalnız bu adı okur (`panel-menu-server.ts`), menü ilk boyamada doğru genişlikte gelir (WEB-214).
 */
export const PANEL_MENU_COOKIE = 'koro_panel_menu';
const NARROW = 'dar';
const ONE_YEAR = 60 * 60 * 24 * 365;

/** Çerez başlığından (`a=1; koro_panel_menu=dar`) tercih; yoksa ya da tanınmıyorsa geniş (saf). */
export function parsePanelMenuCookie(cookieHeader: string | null | undefined): boolean {
  return (cookieHeader ?? '')
    .split(';')
    .some((part) => part.trim() === `${PANEL_MENU_COOKIE}=${NARROW}`);
}

/** Tarayıcı çerezine yazılacak satır. Geniş menü çerezi siler. */
export function panelMenuCookie(collapsed: boolean): string {
  return collapsed
    ? `${PANEL_MENU_COOKIE}=${NARROW}; path=/; max-age=${ONE_YEAR}; SameSite=Lax`
    : `${PANEL_MENU_COOKIE}=; path=/; max-age=0; SameSite=Lax`;
}
