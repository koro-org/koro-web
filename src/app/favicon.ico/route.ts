import { ICON_FILES, SITE_ICON_FILE } from '@/features/pwa/files';
import { iconResponse } from '@/features/pwa/icon';

/**
 * `/favicon.ico` (WEB-213): sayfanın `<link rel="icon">`'undan bağımsız istek (PDF, JSON yanıtı, tarama araçları). Yeni çizim
 * yok, sayfaların simgesiyle aynı PNG; tarayıcı türü başlıktan okur. İstek verisi okunmaz, derlemede üretilir; noktalı
 * yol olduğu için proxy (dil, oturum, sayfa CSP'si) uygulanmaz.
 */
export function GET(): Response {
  return iconResponse(ICON_FILES[SITE_ICON_FILE]);
}
