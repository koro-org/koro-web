/**
 * Tam sayfa geçişi: istemci durumunu (React Query önbelleği, Next yönlendirici önbelleği, form değerleri) bütünüyle
 * bırakır. Çıkışta kullanılır: geri tuşu oturumlu sayfanın bellekteki kopyasını göstermesin.
 */
export function hardNavigate(href: string): void {
  window.location.assign(href);
}
