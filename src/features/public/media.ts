/**
 * Public medya (BE-120): Go'nun kalıcı, içerik adresli logo/kapak adresleri (`logo_public_url`, `cover_public_url`).
 * Önbelleğe ve OG etiketine girebilen tek görsel adresi budur; imzalı kısa ömürlü `logo_url`/`cover_url` hiç
 * okunmaz (≤ 5 dk; önbellekte bayatlar). Adres yalnız `KORO_PUBLIC_MEDIA_ORIGIN` origin'indeyse kabul edilir (CSP
 * `img-src` de yalnız onu yükler); origin tanımsızsa ya da alan yoksa görsel yok. Saf; birim testli.
 */
export function publicMediaUrl(
  value: string | undefined,
  origin: string | undefined,
): string | undefined {
  if (!value || !origin) return undefined;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return undefined;
  }
  if (url.origin !== origin || url.username || url.password || url.pathname === '/') {
    return undefined;
  }
  return url.toString();
}
