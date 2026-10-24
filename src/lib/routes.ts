/**
 * Rota grupları (teknik rapor §4.2). Bu liste yalnız **iyimser** yönlendirme içindir (proxy.ts): oturum
 * cookie'si yoksa giriş sayfasına gönderir. Cookie varsa bile geçerliliğine ve rolüne Go karar verir.
 */
export const PROTECTED_PREFIXES = [
  // (app): giriş yapmış kullanıcı
  '/panel',
  '/profil',
  '/mesajlar',
  '/duyurular',
  '/etkinliklerim',
  '/bildirimler',
  // (org): organizasyon panelleri
  '/kulup',
  '/sirket',
  '/universite',
  // (admin)
  '/admin',
] as const;

export const LOGIN_PATH = '/giris';

/** Öneksiz (dil öneki atılmış) yol korumalı bir gruba mı ait? `/kulupler/x` (public) `/kulup` ile eşleşmez. */
export function isProtectedPath(pathname: string): boolean {
  return PROTECTED_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

/**
 * Girişten sonra dönülecek yol (`?next=`). Açık yönlendirmeyi engeller: yalnız `/` ile başlayan, `//` ya da
 * `/\` olmayan, şema/denetim karakteri içermeyen göreli yollar; aksi halde `fallback`.
 */
export function safeNextPath(value: string | null | undefined, fallback = '/panel'): string {
  if (!value || value.length > 512) return fallback;
  if (!value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) return fallback;
  if (/[\u0000-\u001f\u007f\\]/.test(value)) return fallback;
  return value;
}
