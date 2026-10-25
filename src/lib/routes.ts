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

// Kimlik sayfaları (`(auth)` grubu; noindex, robots'ta kapalı).
export const REGISTER_PATH = '/kayit';
export const VERIFY_EMAIL_PATH = '/dogrula';
export const VERIFY_EDU_PATH = '/dogrula/ogrenci';
export const PASSWORD_RESET_PATH = '/sifre-sifirla';
/** Girişten sonra varsayılan hedef. */
export const HOME_AFTER_LOGIN = '/panel';

/**
 * E-posta bağlantılarının yolları Go'nun istemci sözleşmesidir, değişmez (backend `internal/platform/applink`,
 * 04 §2.1): `<site><yol>#token=…`. Türkçe sayfalara geçici yönlendirme (next.config.ts `redirects`); tarayıcı
 * URL parçasını (`#token=…`) yönlendirmede korur. `/auth/confirm-email-change` ve `/invitations/accept`
 * profil/davet sayfalarıyla (WEB-004 ve sonrası) eklenecek.
 */
export const EMAIL_LINK_REDIRECTS = [
  { source: '/auth/verify-email', destination: VERIFY_EMAIL_PATH },
  { source: '/auth/reset-password', destination: PASSWORD_RESET_PATH },
  { source: '/auth/verify-edu', destination: VERIFY_EDU_PATH },
] as const;

/** Arama motoruna kapalı kimlik yolları (robots.ts). `/auth` e-posta bağlantısı yönlendirmeleridir. */
export const AUTH_PATHS = [
  LOGIN_PATH,
  REGISTER_PATH,
  VERIFY_EMAIL_PATH,
  PASSWORD_RESET_PATH,
  '/auth',
] as const;

function underAny(pathname: string, prefixes: readonly string[]): boolean {
  return prefixes.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

/** Öneksiz (dil öneki atılmış) yol korumalı bir gruba mı ait? `/kulupler/x` (public) `/kulup` ile eşleşmez. */
export function isProtectedPath(pathname: string): boolean {
  return underAny(pathname, PROTECTED_PREFIXES);
}

/**
 * Girişten sonra dönülecek yol (`?next=`). Açık yönlendirmeyi engeller: yalnız `/` ile başlayan, `//` ya da
 * `/\\` olmayan, şema/denetim karakteri/ters bölü içermeyen göreli yollar. Yol ayrıca URL olarak çözülür:
 * normalleşmiş hâli (`/.//x`, `/%2e%2e//x` → `//x`) yine origin dışını göstermemeli. Kimlik sayfaları (döngü) ve
 * `/api` hedef olamaz. Aksi hâlde `fallback`.
 */
export function safeNextPath(
  value: string | null | undefined,
  fallback = HOME_AFTER_LOGIN,
): string {
  if (!value || value.length > 512) return fallback;
  if (!value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) return fallback;
  if (/[\u0000-\u001f\u007f\\]/.test(value)) return fallback;
  const base = 'http://koro.invalid';
  let url: URL;
  try {
    url = new URL(value, base);
  } catch {
    return fallback;
  }
  if (url.origin !== base || url.pathname.startsWith('//')) return fallback;
  if (underAny(url.pathname, [...AUTH_PATHS, '/api'])) return fallback;
  return `${url.pathname}${url.search}${url.hash}`;
}
